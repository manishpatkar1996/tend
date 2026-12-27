// Update a skill: a rule drafted from a correction becomes a candidate version, which is replayed against the
// skill's keepers (accepted answers). It goes live only if every pinned keeper and at least 95% of the rest still
// match; otherwise it is held. Every applied change can be undone.
import { and, desc, eq, ne } from 'drizzle-orm';
import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { llmMode, liveModel, mockModel } from '@/lib/ai/models';
import { checkDocument, liveBody, skillContext } from './executor';

export const PASS_OTHERS = 0.95;
export type ReplayResult = { keeperId: number; label: string; pinned: boolean; ok: boolean; changed: { check: string; expected: string; got: string }[] };
export type ReplaySummary = { total: number; pass: number; pinnedFail: number; results: ReplayResult[]; applied: boolean };

/** Add a rule to a SKILL.md body: under "## Rules", and bump the version line. */
export function withRule(body: string, rule: string, version: number) {
  const line = `- ${rule.replace(/^[-\s]+/, '').trim()}`;
  let out = /\n## Rules\n/.test(body) ? body.replace(/\n## Rules\n((?:- .*\n?)*)/, (m, rules: string) => `\n## Rules\n${rules.replace(/\n?$/, '\n')}${line}\n`) : `${body.trimEnd()}\n\n## Rules\n${line}\n`;
  out = out.replace(/version: 1\.\d+/, `version: 1.${version}`);
  return out;
}

/** One rule line from a correction. Haiku when live; the wrap-up's suggested rule otherwise. */
export async function draftRule(o: { skillName: string; correction: string; suggested: string; model?: LanguageModel }) {
  const live = llmMode() === 'live' && !o.model;
  const model = o.model ?? (live ? liveModel('fast') : mockModel(JSON.stringify({ rule: o.suggested })));
  const res = await generateText({
    model,
    telemetry: { isEnabled: true, functionId: 'draft-rule' },
    system: 'You turn a person\u2019s correction of an AI check into one rule for the skill\u2019s instructions. The rule must apply to any vendor, not just this one: no vendor names, amounts or line numbers. One sentence, plain English, starting with the thing it covers, e.g. "After-hours or overtime: ...".',
    prompt: `Skill: ${o.skillName}\nCorrection: ${o.correction}\nA suggested wording: ${o.suggested}`,
    output: Output.object({ schema: z.object({ rule: z.string() }) }),
  });
  return res.output.rule.trim();
}

/** Save a candidate version (status checking). */
export async function proposeVersion(db: Db, o: { skillId: string; rule: string; source: string; createdBy: string; whenLabel: string }) {
  const [skill] = await db.select().from(t.skills).where(eq(t.skills.id, o.skillId));
  const [top] = await db.select().from(t.skillVersions).where(eq(t.skillVersions.skillId, o.skillId)).orderBy(desc(t.skillVersions.version)).limit(1);
  const version = Math.max(top?.version ?? 0, skill.liveVersion) + 1;
  const [live] = await db.select().from(t.skillVersions).where(and(eq(t.skillVersions.skillId, o.skillId), eq(t.skillVersions.version, skill.liveVersion)));
  const base = live?.body ?? (await liveBody(db, o.skillId)) ?? '';
  const [row] = await db.insert(t.skillVersions).values({ skillId: o.skillId, version, body: withRule(base, o.rule, version), change: o.rule, source: o.source, status: 'checking', whenLabel: o.whenLabel, createdBy: o.createdBy }).returning();
  return row;
}

/** Replay a version against every keeper that has a document. */
export async function replay(db: Db, o: { skillId: string; version: number; personaId: string; model?: LanguageModel }) {
  const keepers = (await db.select().from(t.keepers).where(eq(t.keepers.skillId, o.skillId))).filter((k) => k.documentId && k.expected.length);
  const docs = await db.select().from(t.documents);
  const context = await skillContext(db, o.skillId, null, o.personaId, o.version);
  const results: ReplayResult[] = [];
  for (const k of keepers) {
    const doc = docs.find((d) => d.id === k.documentId);
    if (!doc) continue;
    const { findings } = await checkDocument(db, { skillId: o.skillId, doc, context, model: o.model, missingOptional: doc.couldnt.length ? ['Timesheet or delivery note'] : [] });
    const changed = k.expected.flatMap((e) => {
      const got = findings.find((f) => f.check === e.check)?.status ?? 'missing';
      return got === e.status ? [] : [{ check: e.check, expected: e.status, got }];
    });
    results.push({ keeperId: k.id, label: k.label, pinned: k.pinned, ok: changed.length === 0, changed });
  }
  const pinned = results.filter((r) => r.pinned);
  const others = results.filter((r) => !r.pinned);
  const pinnedFail = pinned.filter((r) => !r.ok).length;
  const pass = results.filter((r) => r.ok).length;
  const othersOk = others.length === 0 || others.filter((r) => r.ok).length / others.length >= PASS_OTHERS;
  return { total: results.length, pass, pinnedFail, results, applied: pinnedFail === 0 && othersOk } satisfies ReplaySummary;
}

const checkText = (r: ReplaySummary) => r.pass === r.total ? `Checked against ${r.total} past answers: all still right` : `Checked against ${r.total} past answers: ${r.pass} still right`;

/** Apply a checked version if the replay passed; otherwise hold it. */
export async function settle(db: Db, skillId: string, version: number, r: ReplaySummary) {
  const text = checkText(r);
  if (!r.applied) {
    await db.update(t.skillVersions).set({ status: 'held', check: text + (r.pinnedFail ? '; a pinned answer changed' : '') }).where(and(eq(t.skillVersions.skillId, skillId), eq(t.skillVersions.version, version)));
    return false;
  }
  await db.update(t.skillVersions).set({ status: 'superseded' }).where(and(eq(t.skillVersions.skillId, skillId), eq(t.skillVersions.status, 'live')));
  await db.update(t.skillVersions).set({ status: 'live', check: text }).where(and(eq(t.skillVersions.skillId, skillId), eq(t.skillVersions.version, version)));
  await db.update(t.skills).set({ liveVersion: version }).where(eq(t.skills.id, skillId));
  return true;
}

/** Undo an applied version: the skill goes back to the newest version below it that isn't undone or held. */
export async function undoVersion(db: Db, skillId: string, version: number) {
  await db.update(t.skillVersions).set({ status: 'undone' }).where(and(eq(t.skillVersions.skillId, skillId), eq(t.skillVersions.version, version)));
  const rows = await db.select().from(t.skillVersions).where(and(eq(t.skillVersions.skillId, skillId), ne(t.skillVersions.status, 'undone')));
  const back = rows.filter((r) => r.version < version && r.status !== 'held' && r.status !== 'checking').sort((a, b) => b.version - a.version)[0];
  const [skill] = await db.select().from(t.skills).where(eq(t.skills.id, skillId));
  if (back && skill.liveVersion === version) {
    await db.update(t.skillVersions).set({ status: 'live' }).where(eq(t.skillVersions.id, back.id));
    await db.update(t.skills).set({ liveVersion: back.version }).where(eq(t.skills.id, skillId));
  }
  return back?.version ?? skill.liveVersion;
}

/** The whole update: propose, replay, apply or hold. */
export async function updateSkill(db: Db, o: { skillId: string; rule: string; source: string; personaId: string; whenLabel: string; model?: LanguageModel }) {
  const v = await proposeVersion(db, { skillId: o.skillId, rule: o.rule, source: o.source, createdBy: o.personaId, whenLabel: o.whenLabel });
  const r = await replay(db, { skillId: o.skillId, version: v.version, personaId: o.personaId, model: o.model });
  const applied = await settle(db, o.skillId, v.version, r);
  await db.insert(t.events).values({ type: 'skill_update', data: { skillId: o.skillId, version: v.version, rule: o.rule, applied, pass: r.pass, total: r.total, pinnedFail: r.pinnedFail } });
  return { version: v.version, replay: r, applied };
}

/** Several rules as consecutive candidate versions (each builds on the one before), status proposed. */
export async function proposeChain(db: Db, o: { skillId: string; rules: string[]; source: string; createdBy: string; whenLabel: string; status?: string }) {
  const [skill] = await db.select().from(t.skills).where(eq(t.skills.id, o.skillId));
  const [top] = await db.select().from(t.skillVersions).where(eq(t.skillVersions.skillId, o.skillId)).orderBy(desc(t.skillVersions.version)).limit(1);
  const [live] = await db.select().from(t.skillVersions).where(and(eq(t.skillVersions.skillId, o.skillId), eq(t.skillVersions.version, skill.liveVersion)));
  let body = live?.body ?? (await liveBody(db, o.skillId)) ?? '';
  let version = Math.max(top?.version ?? 0, skill.liveVersion);
  const versions: number[] = [];
  for (const rule of o.rules) {
    version += 1;
    body = withRule(body, rule, version);
    await db.insert(t.skillVersions).values({ skillId: o.skillId, version, body, change: rule, source: o.source, status: o.status ?? 'proposed', whenLabel: o.whenLabel, createdBy: o.createdBy });
    versions.push(version);
  }
  return versions;
}

/** Make the last version of a chain live; the earlier ones in it count as superseded. */
export async function applyChain(db: Db, skillId: string, versions: number[], check: string) {
  await db.update(t.skillVersions).set({ status: 'superseded' }).where(and(eq(t.skillVersions.skillId, skillId), eq(t.skillVersions.status, 'live')));
  for (const v of versions) await db.update(t.skillVersions).set({ status: v === versions[versions.length - 1] ? 'live' : 'superseded', check }).where(and(eq(t.skillVersions.skillId, skillId), eq(t.skillVersions.version, v)));
  await db.update(t.skills).set({ liveVersion: versions[versions.length - 1] }).where(eq(t.skills.id, skillId));
}
