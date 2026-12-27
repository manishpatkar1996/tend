/* eslint-disable @typescript-eslint/no-explicit-any */
// Loads the demo story. All data is made up. Source: src/db/seed-data.json (the v2 reconciliation story; see docs/SPEC-V2.md section 15).
import { sql } from 'drizzle-orm';
import data from './seed-data.json';
import * as t from './schema';
import { GOLDEN, LICENSE_CHECKS, NDA_BODY_V3 } from '../lib/skills/fixtures';
import type { Db } from './client';

const D: any = data;
// Plain-English checks on each workflow's inputs (v2). Tend runs them before the skill.
const INPUT_RULES: Record<string, { text: string; on: boolean; source: string }[]> = {
  nda: [
    { text: 'Opening balance equals yesterday\u2019s closing balance in the ledger', on: true, source: 'From the reconciliation procedure' },
    { text: 'Every Fund A cash account is on a statement', on: true, source: 'From the reconciliation procedure' },
    { text: 'Statement date is the last business day', on: true, source: 'Added by Sarah' },
  ],
  stmt: [{ text: 'Every position in the books is on the file', on: true, source: 'From the reconciliation procedure' }],
};
const SRC_APP: Record<string, string> = { outlook: 'outlook', teams: 'teams', coupa: 'coupa', servicenow: 'servicenow', cal: 'cal', tend: 'tend' };

export function workflowStepsFor(w: any): { name: string; kind: string; skillId: string | null; description: string; whenText: string | null; produces: string | null; gate: boolean }[] {
  const detail = D.wfDetail[w.id];
  if (w.id === 'nda' && detail?.steps) {
    return detail.steps.map(([name, kind, skillId, desc, o]: any) => ({ name, kind, skillId, description: desc || '', whenText: o?.when || null, produces: o?.out || null, gate: !!o?.gate || kind === 'you' }));
  }
  return [
    { name: 'Gather the inputs', kind: 'tend', skillId: null, description: 'Collects what the steps need', whenText: null, produces: null, gate: false },
    ...w.steps.map(([name, skillId]: any) => ({ name, kind: skillId ? 'skill' : 'gap', skillId, description: '', whenText: null, produces: null, gate: false })),
    { name: 'Review and finish', kind: 'you', skillId: null, description: 'You check the result before anything goes out', whenText: null, produces: null, gate: true },
  ];
}

/** True when the database holds an older demo story (before the reconciliation story): it should be reloaded once. */
export async function seedOutdated(db: Db) {
  const res: any = await db.execute(sql`select count(*)::int as n from documents where id = 'g-dup' and kind = 'statement'`);
  return ((res.rows ?? res)[0]?.n ?? 0) === 0;
}

export async function seedIfEmpty(db: Db) {
  const res: any = await db.execute(sql`select count(*)::int as n from personas`);
  const n = (res.rows ?? res)[0]?.n ?? 0;
  if (n > 0) return false;
  await seed(db);
  return true;
}

export async function resetDemo(db: Db) {
  await db.execute(sql`truncate table run_feedback, events, signals, proposals, nights, findings, run_steps, runs, chat_messages, chats, started_tasks, tasks, keepers, skill_versions, workflow_prefs, workflow_steps, workflows, skills, twin_facts, twins, documents, purchase_orders, vendors, demo_state, personas restart identity cascade`);
  await seed(db);
}

export async function seed(db: Db) {
  // personas and twins
  await db.insert(t.personas).values(Object.entries(D.users).map(([id, u]: any) => ({ id, name: u.name, first: u.first, role: u.role, initials: u.ini, team: id === 'alex' ? 'Core AI' : 'Operations' })));
  await db.insert(t.twins).values(Object.keys(D.users).map((id) => ({ personaId: id, access: { ...D.access }, onboarded: id !== 'sarah', toolkit: D.mine[id] ?? [] })));
  const facts: any[] = [];
  for (const [pid, m] of Object.entries(D.memory) as any) {
    const push = (section: string, rows: any[]) => rows.forEach((x) => facts.push({ personaId: pid, section, skillId: x.skill || null, text: x.t, source: x.src, when: x.when || null, status: x.st || 'ok', usedCount: x.used ?? null, conflict: x.conflict || null, expiresLabel: x.exp || null }));
    push('work', m.work); push('everywhere', m.all); push('right_now', m.recent); push('skill', m.skill);
  }
  if (facts.length) await db.insert(t.twinFacts).values(facts);

  // skills and versions
  await db.insert(t.skills).values(D.skills.map((s: any) => ({ id: s.id, name: s.name, description: s.desc, team: s.team, clearedFor: s.cleared, notFor: s.notFor || null, inputs: s.inputs || null, outcomeMetric: s.outcome || null, approvalRequired: !!s.approval, liveVersion: s.v, stats: { uses: s.uses, accept: s.accept, pick: s.pick, keepers: s.keepers, expert: s.expert, trend: D.trend[s.id] }, isNew: !!s.isNew })));
  const versions: any[] = [];
  for (const s of D.skills) for (const v of s.timeline) versions.push({ skillId: s.id, version: v.v, body: s.id === 'nda' && v.v === s.v ? NDA_BODY_V3 : null, change: v.change, source: v.src, check: v.check, status: v.v === s.v ? 'live' : 'superseded', whenLabel: v.when });
  await db.insert(t.skillVersions).values(versions);
  // Saved answers: accepted answers every change to the cash skill is replayed against (the saved statements are documents too).
  const lark = D.documents.larkspur;
  await db.insert(t.keepers).values([
    { skillId: 'nda', label: 'Northbridge Fund A cash statement, Friday', documentId: 'larkspur', expected: lark.rows.map((r: any) => ({ check: r[0], status: r[2] === 'esc' ? 'escalate' : r[2] })), pinned: false, expert: false },
    ...GOLDEN.map((g, i) => ({ skillId: 'nda', label: g.title, documentId: g.id, expected: g.checks.map((c) => ({ check: c[0], status: c[2] })), pinned: i === 0, expert: true })),
  ]);

  // workflows
  for (const [i, w] of D.workflows.entries()) {
    const det = D.wfDetail[w.id] || { sources: [], inputs: [], rules: [], output: null, time: [null, null] };
    await db.insert(t.workflows).values({ id: w.id, ownerId: 'sarah', name: w.name, description: w.ev, perWeek: w.per || 0, perLabel: w.perLabel || null, isNew: !!w.isNew, sources: det.sources.map(([app, where, what]: any) => ({ app: SRC_APP[app] || app, where, what })), inputs: det.inputs.map(([name, format, from, required]: any) => ({ name, format, from, required })), rules: det.rules, output: det.output, timeWith: det.time?.[0] ?? null, timeBefore: det.time?.[1] ?? null, coverage: w.cov || null, createdFrom: i < 6 ? 'onboarding' : null });
    if (INPUT_RULES[w.id]) await db.update(t.workflows).set({ inputRules: INPUT_RULES[w.id] }).where(sql`id = ${w.id}`);
    await db.insert(t.workflowSteps).values(workflowStepsFor(w).map((s, position) => ({ workflowId: w.id, position, ...s })));
  }
  for (const [wid, prefs] of Object.entries(D.wfPrefs) as any) await db.insert(t.workflowPrefs).values(prefs.map((p: any) => ({ workflowId: wid, personaId: 'sarah', text: p.t, source: p.src, whenLabel: p.when || null })));

  // documents
  await db.insert(t.documents).values(Object.entries(D.documents).map(([id, d]: any) => ({ id, kind: d.doc === 'corporate action' ? 'corporate_action' : 'statement', fileName: d.file, who: d.who, vendorKind: d.kind, po: d.po || null, title: d.title, lines: d.clauses, checks: id === 'license' ? LICENSE_CHECKS : d.rows || [], couldnt: d.couldnt || [] })));
  await db.insert(t.documents).values(GOLDEN.map((g) => ({ id: g.id, kind: 'statement', fileName: g.fileName, who: g.who, vendorKind: g.vendorKind, po: g.po, title: g.title, lines: g.lines, checks: g.checks, couldnt: [] })));

  // tasks per persona and day
  await db.insert(t.tasks).values(D.tasks.map((k: any, position: number) => ({ id: k.id, personaId: k.persona, day: k.day, grp: k.g, type: k.type, title: k.title, meta: k.meta || null, sourceApp: k.src?.[0] || null, sourceWhere: k.src?.[1] || null, workflowId: k.wf || null, skillId: k.skill || null, documentId: k.file || null, canned: k.canned || null, action: k.act || null, coach: k.coach || null, result: k.result || null, go: k.go || null, chat: k.chat || null, cond: k.cond || null, position })));

  // run history
  for (const [wid, list] of Object.entries(D.pastRuns) as any) for (const r of list) {
    await db.insert(t.runs).values({ workflowId: wid, personaId: 'sarah', title: r.t, status: 'done', outcome: r.outcome, whenLabel: r.when, day: -1, summary: { inputs: r.inputs, result: r.result, why: r.why, dur: r.dur, steps: r.steps, cat: r.cat || null } });
  }

  // things to improve and suggestions
  const props: any[] = [];
  for (const u of D.updates.sarah) props.push({ id: u.id, personaId: 'sarah', workflowId: u.wf || 'nda', kind: u.apply === 'coupa' ? 'access' : 'preference', title: u.t, detail: u.d, tag: u.tag, apply: u.apply, status: 'open', day: 0 });
  for (const [wid, list] of Object.entries(D.workflowProposals) as any) for (const p of list) props.push({ id: p.id, personaId: 'sarah', workflowId: wid, kind: p.tag === 'Adds a step' ? 'add_step' : p.tag === 'Changes the inputs' ? 'input_change' : 'workflow_change', title: p.t, detail: p.d, tag: p.tag, apply: p.id, status: 'open', day: p.from });
  for (const s of D.suggestedWorkflows) props.push({ id: 'sw-' + s.id, personaId: 'sarah', kind: 'new_workflow', title: s.name, detail: s.ev, apply: s.id, diff: { steps: s.steps, src: s.src, inputs: s.inputs }, status: 'open', day: s.from });
  await db.insert(t.proposals).values(props);

  // earlier chats
  for (const c of D.chats) {
    await db.insert(t.chats).values({ id: c.id, personaId: c.user, title: c.title, day: c.day });
    await db.insert(t.chatMessages).values(c.msgs.map((m: any) => ({ chatId: c.id, personaId: c.user, kind: m.k === 'u' ? 'user' : 'assistant', payload: { text: m.text } })));
  }

  // fixtures
  // The fund ledger's cash accounts (the purchase_orders table) and counterparties with their settlement instructions (vendors).
  await db.insert(t.purchaseOrders).values([
    { id: 'Fund A USD cash account', vendor: 'Northbridge Custody', description: 'Fund A USD cash at Northbridge, closing balance $4,361,829.75 in the ledger', remaining: 4361830, costCenter: 'FUNDA' },
    { id: 'Fund A prime brokerage cash account', vendor: 'Halden Prime', description: 'Fund A cash at Halden Prime, closing balance $10,208,496.42 in the ledger', remaining: 10208496, afterHoursPreapproved: false, costCenter: 'FUNDA' },
    { id: 'Fund A EUR cash account', vendor: 'Northbridge Custody', description: 'Fund A EUR cash at Northbridge', remaining: 1204500, costCenter: 'FUNDA' },
    { id: 'Fund C USD cash account', vendor: 'Northbridge Custody', description: 'Fund C USD cash at Northbridge', remaining: 2200000, costCenter: 'FUNDC' },
  ]);
  await db.insert(t.vendors).values([
    { id: 'northbridge', name: 'Northbridge Custody', bankLast4: '4471' },
    { id: 'halden', name: 'Halden Prime', bankLast4: '3381' },
    { id: 'ashby', name: 'Ashby Lane Capital', bankLast4: '5512' },
    { id: 'corvid', name: 'Corvid Bank', bankLast4: '7730' },
  ]);
  await db.insert(t.demoState).values({ id: 1, day: 0, autoRun: false });
}
