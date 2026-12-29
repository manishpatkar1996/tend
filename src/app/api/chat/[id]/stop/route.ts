import { getSession } from '@/lib/session';
import { requestStop } from '@/lib/chat/reply';

// The Stop button: the reply being written in this chat stops where it is and keeps what it wrote.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, personaId } = await getSession();
  await requestStop(db, personaId, id);
  return Response.json({ ok: true });
}
