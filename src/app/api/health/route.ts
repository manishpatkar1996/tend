import { connection } from 'next/server';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { llmMode, MODEL_IDS } from '@/lib/ai/models';
import { memoryMode } from '@/lib/ai/memory';
import { lastExport, tracingMode } from '@/lib/ai/tracing';

// Public check: which database the app is using and whether the seed loaded.
export async function GET() {
  await connection();
  try {
    const db = await getDb();
    const count = async (table: string) => {
      const r = await db.execute(sql.raw(`select count(*)::int as n from ${table}`));
      const rows = (r as unknown as { rows?: { n: number }[] }).rows ?? (r as unknown as { n: number }[]);
      return rows[0]?.n ?? 0;
    };
    return Response.json({
      ok: true,
      database: process.env.DATABASE_URL ? 'neon' : 'pglite',
      // Which models answer: live only when LLM_MODE=live and a key is set. Never shows the key.
      llm: llmMode(),
      models: llmMode() === 'live' ? MODEL_IDS : null,
      keySet: !!process.env.ANTHROPIC_API_KEY,
      // Where model calls are traced: arize when ARIZE_SPACE_ID and ARIZE_API_KEY are set.
      tracing: tracingMode(),
      // Where the twin's long-term memory lives: mem0 when MEM0_API_KEY is set.
      memory: memoryMode(),
      // Whether Arize accepted the last batch of spans this server sent (null until a model call is traced).
      tracingLastExport: lastExport(),
      personas: await count('personas'),
      workflows: await count('workflows'),
      tasks: await count('tasks'),
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local',
    });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
