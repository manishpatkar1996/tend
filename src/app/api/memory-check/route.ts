import { connection } from 'next/server';
import { memory, memoryMode, memoryUserId } from '@/lib/ai/memory';

// Behind the password gate. Saves one test memory for a test user in Mem0, waits until Mem0 has extracted it,
// finds it with a search, lists it, then deletes it. Shows each step's result and timing.
export async function GET() {
  await connection();
  const store = memory();
  const steps: { step: string; ok: boolean; ms: number; detail?: unknown }[] = [];
  const run = async (step: string, f: () => Promise<unknown>) => {
    const t0 = Date.now();
    try { const detail = await f(); steps.push({ step, ok: true, ms: Date.now() - t0, detail }); return detail; } catch (e) { steps.push({ step, ok: false, ms: Date.now() - t0, detail: e instanceof Error ? e.message : String(e) }); return null; }
  };
  const persona = 'memory-check';
  await run('reset the test user', () => store.reset([persona]));
  await run('add', () => store.add(persona, [{ role: 'user', content: 'For vendor invoices, Rachel Kim approves anything over $50,000 and I like vendor emails short.' }, { role: 'assistant', content: 'Noted.' }]));
  // Mem0 extracts memories in the background; wait up to 20 seconds for them to appear.
  let found: unknown = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) {
    found = await store.search(persona, 'Who approves large invoices?', 3).catch(() => []);
    if (Array.isArray(found) && found.length) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  steps.push({ step: 'search', ok: Array.isArray(found) && found.length > 0, ms: Date.now() - t0, detail: found });
  const listed = await run('list', () => store.list(persona));
  await run('delete the test memories', () => store.reset([persona]));
  const ok = steps.every((s) => s.ok);
  return Response.json({ memory: memoryMode(), userId: memoryUserId(persona), ok, listed: Array.isArray(listed) ? listed.length : null, steps, result: ok ? 'Mem0 saved, found, listed and deleted a test memory.' : 'A step failed: see steps.' });
}
