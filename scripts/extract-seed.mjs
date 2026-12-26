// One-off: pull the sample data out of the prototype (reference/prototype/app.js) into src/db/seed-data.json.
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync(process.argv[2], 'utf8');
const cut = (a, b) => { const i = src.indexOf(a); const j = src.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j); };
const code = [
  cut('/* ---------- sample data (made up) ---------- */', 'function applyV15'),
  cut('const WORKFLOWS = [', 'function skillStatus'),
  cut('const WF_DETAIL = {', 'function wfDetail'),
  cut('function queueFor(S) {', 'function Improve('),
  'const TREND_ = ' + cut('const TREND = ', ';\n').slice('const TREND = '.length) + ';',
  'const MINE_ = ' + cut('const MINE = ', ';\n').slice('const MINE = '.length) + ';',
  cut('const GOOD = {', 'const SUMMARY'),
  'const RECO_ = ' + cut('const RECO = ', ';\n').slice('const RECO = '.length) + ';',
].join('\n');
const ctx = { html: () => '', I: () => '', useState: () => [], console, Object, Math, JSON, Array, String, Set };
vm.createContext(ctx);
vm.runInContext(code + `
const S0 = seed();
const tasksFor = (persona, day, ahead, v) => queueFor({ ...S0, persona, day, ahead, trust: { ...S0.trust, nda: { st: ahead ? 'trusted' : 'checking' } }, skills: S0.skills.map((s) => s.id === 'nda' ? { ...s, v } : s), started: [] });
const tasks = [];
for (const persona of ['sarah', 'mike', 'alex']) for (let day = 0; day < 4; day++) {
  const base = tasksFor(persona, day, false, 3).map((t) => ({ ...t, cond: null }));
  const extra = tasksFor(persona, day, true, 5).filter((t) => !base.some((b) => b.id === t.id)).map((t) => ({ ...t, cond: t.id.startsWith('rd-') ? 'auto_run' : 'skill_v5' }));
  for (const t of base) { if (t.id === 'in-kes') t.cond = 'not_auto_run'; tasks.push({ persona, day, ...t }); }
  for (const t of extra) tasks.push({ persona, day, ...t });
}
globalThis.OUT = { users: USERS, days: DAYS, documents: NDAS, skillBody: NDA_BODY, skills: S0.skills, memory: S0.memory, wfPrefs: S0.wfPrefs, access: S0.access, updates: S0.updates, workflows: WORKFLOWS, recoWho: RECOWHO, wfDetail: WF_DETAIL, pastRuns: PAST_RUNS, suggestedWorkflows: SUGG_WF, workflowProposals: WFPROPS, trend: TREND_, mine: MINE_, reco: RECO_, good: GOOD, chats: S0.chats, tasks };
`, ctx);
fs.writeFileSync(process.argv[3], JSON.stringify(ctx.OUT, null, 1));
console.log('tasks', ctx.OUT.tasks.length, 'skills', ctx.OUT.skills.length, 'workflows', ctx.OUT.workflows.length);
