// New skills: drafted from a description (Sonnet when live, a template otherwise) or pasted as a SKILL.md.
import matter from 'gray-matter';
import { eq } from 'drizzle-orm';
import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { llmMode, liveModel, mockModel } from '@/lib/ai/models';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'skill';

export function templateSkill(name: string, what: string) {
  return `---\nname: ${slug(name)}\ndescription: ${what.replace(/\n/g, ' ').trim()}\nnot_for: anything that sends, approves or pays\ncleared_for: Operations work. Confidential data, not MNPI.\nversion: 1.1\n---\n# ${name}\n\n1. Read what the person attached or pasted.\n2. Do this: ${what.trim()}\n3. Quote the source line for anything you rely on.\n4. Say what you couldn't check.\n\n## Rules\n- Drafts only. Never send, approve or pay.\n`;
}

export async function draftSkillBody(name: string, what: string, o: { model?: LanguageModel } = {}) {
  const live = llmMode() === 'live' && !o.model;
  const model = o.model ?? (live ? liveModel('skill') : mockModel(JSON.stringify({ body: templateSkill(name, what) })));
  const res = await generateText({
    model,
    telemetry: { isEnabled: true, functionId: 'draft-skill' },
    system: 'You write SKILL.md files for an operations team\u2019s AI assistant. Front matter: name (kebab-case), description (when to use it), not_for, cleared_for, version: 1.1. Then numbered steps and a short "## Rules" list. The skill only reads and drafts: it never sends, approves or pays. Plain English, under 250 words.',
    prompt: `Skill name: ${name}\nWhat it should do: ${what}`,
    output: Output.object({ schema: z.object({ body: z.string() }) }),
  });
  return res.output.body;
}

/** Save a new skill (v1, not yet checked) and add it to the person's skills. Returns its id. */
export async function saveNewSkill(db: Db, personaId: string, o: { name: string; body: string; source: string; whenLabel: string }) {
  const fm = matter(o.body).data as { name?: string; description?: string; not_for?: string; cleared_for?: string };
  let id = slug(o.name || fm.name || 'skill');
  if ((await db.select().from(t.skills).where(eq(t.skills.id, id))).length) id = `${id}-${crypto.randomUUID().slice(0, 4)}`;
  await db.insert(t.skills).values({ id, name: o.name || fm.name || 'New skill', description: fm.description ?? o.name, team: 'Operations', clearedFor: fm.cleared_for ?? 'Operations work. Confidential data, not MNPI.', notFor: fm.not_for ?? null, approvalRequired: false, liveVersion: 1, stats: { uses: 0, accept: 0, pick: 0, keepers: 0 }, isNew: true });
  await db.insert(t.skillVersions).values({ skillId: id, version: 1, body: o.body, change: 'First version', source: o.source, check: 'Not yet checked: needs 3 saved answers', status: 'live', whenLabel: o.whenLabel, createdBy: personaId });
  const [tw] = await db.select().from(t.twins).where(eq(t.twins.personaId, personaId));
  if (tw && !tw.toolkit.includes(id)) await db.update(t.twins).set({ toolkit: [...tw.toolkit, id] }).where(eq(t.twins.personaId, personaId));
  return id;
}
