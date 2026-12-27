// Live eval: run Match and explain cash breaks with the real model on statements whose answers are known, and report how
// many checks match, quote failures, latency and cost. Needs ANTHROPIC_API_KEY. Run: npx tsx scripts/live-eval.ts
// In CI: the "Live eval" GitHub Action (manual), with the key as a repository secret.
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '../src/db/schema';
import { seed } from '../src/db/seed';
import { checkDocument, skillContext } from '../src/lib/skills/executor';
import { costOf, MODEL_IDS } from '../src/lib/ai/models';
import { money } from '../src/lib/format';

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) { console.error('live-eval: set ANTHROPIC_API_KEY'); process.exit(1); }
  process.env.LLM_MODE = 'live';
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = pdb as any;
  await seed(db);
  const docs = (await db.select().from(schema.documents)).filter((d: { id: string }) => ['larkspur', 'corvane', 'g-dup', 'g-rate', 'g-north', 'g-bank'].includes(d.id));
  const context = await skillContext(db, 'nda', null, 'sarah');
  const rows: { doc: string; checks: number; match: number; quoteFail: number; ms: number; cost: number; misses: string[] }[] = [];
  for (const doc of docs) {
    const t0 = Date.now();
    const { findings, usage } = await checkDocument(db, { skillId: 'nda', doc, context, live: true, missingOptional: doc.couldnt.length ? ['Timesheet or delivery note'] : [] });
    const ms = Date.now() - t0;
    const expected = doc.checks.map((c: unknown[]) => ({ check: c[0] as string, status: (c[2] === 'esc' ? 'escalate' : c[2]) as string }));
    const misses: string[] = [];
    let match = 0;
    for (const e of expected) {
      const got = findings.find((f) => f.check === e.check)?.status ?? 'missing';
      if (got === e.status) match++; else misses.push(`${e.check}: expected ${e.status}, got ${got}`);
    }
    rows.push({ doc: doc.fileName, checks: expected.length, match, quoteFail: findings.filter((f) => f.quoteOk === false).length, ms, cost: costOf('skill', usage) ?? 0, misses });
    console.log(`${doc.fileName}: ${match}/${expected.length} checks match, ${ms} ms`);
  }
  const total = rows.reduce((n, r) => n + r.checks, 0);
  const match = rows.reduce((n, r) => n + r.match, 0);
  const md = [
    `# Live eval: Match and explain cash breaks v1.3 on ${MODEL_IDS.skill}`, '',
    `${match} of ${total} checks match (${Math.round((match / total) * 100)}%). Quote failures: ${rows.reduce((n, r) => n + r.quoteFail, 0)}. Total cost ${money(rows.reduce((n, r) => n + r.cost, 0))}. Median latency ${rows.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(rows.length / 2)]} ms.`, '',
    '| Statement | Checks matching | Quote failures | Latency | Cost | Misses |', '|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.doc} | ${r.match}/${r.checks} | ${r.quoteFail} | ${r.ms} ms | ${money(r.cost)} | ${r.misses.join('; ') || 'none'} |`),
  ].join('\n');
  const dir = path.join(process.cwd(), 'eval-results');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  fs.writeFileSync(path.join(dir, `live-eval-${stamp}.md`), md + '\n');
  fs.writeFileSync(path.join(dir, `live-eval-${stamp}.json`), JSON.stringify(rows, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
  console.log('\n' + md);
}
main().catch((e) => { console.error(e); process.exit(1); });
