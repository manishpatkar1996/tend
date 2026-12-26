import { connection } from 'next/server';
import { getDb } from '@/db/client';
import { runNight } from '@/lib/night';

// The overnight run for a scheduler (Vercel Cron sends "Authorization: Bearer <CRON_SECRET>").
// It analyses the day and writes suggestions; it moves the demo to the next day only with ?advance=1,
// so a schedule never changes the story under someone who is presenting it.
export async function GET(req: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return Response.json({ error: 'Not allowed' }, { status: 401 });
  const advance = new URL(req.url).searchParams.get('advance') === '1';
  const r = await runNight(await getDb(), { advance });
  return Response.json({ ok: true, ...r });
}
