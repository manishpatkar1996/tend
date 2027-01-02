// "Where do people get stuck?" from Alex's Home chat. Until run 103 a lead's chat offered Sarah's follow-ups ("What can
// Tend do for cash breaks?", "What did my last runs find?", answered "Nothing has run for you yet. Attach a statement"),
// and his own question got "I can explain the checks ..." in mock mode, with no tool for the live model either. The
// whereStuck tool reads the same team totals as his Home's panel (`teamStuckFor`), and his follow-ups are about the team.
import { describe, it, expect, beforeEach } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import * as schema from '@/db/schema';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { replyToChat, STUCK_ASK } from '@/lib/chat/reply';
import { readOnlyTools } from '@/lib/ai/tools';
import { teamStuckFor, stuckRows } from '@/lib/team-stuck';
import { suggestionsFor } from '@/components/chat-stream';
import { freshDb } from './fresh-db';

let db: Db;
beforeEach(async () => {
  db = await freshDb();
});
const fromHome = async (personaId: string, text: string) => {
  const id = await chat.startChat(db, personaId, 0, { text });
  const reply = (await replyToChat(db, personaId, id))!.payload as { text: string; tools?: string[] };
  const kinds = (await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id))).map((m) => m.kind);
  return { ...reply, kinds };
};
const Q = 'Where do people get stuck?';
const none = { hasReview: false, accepted: false, drafted: false, hasDoc: false };

describe('where people get stuck, asked in a chat', () => {
  it('reads the same team totals as Alex\u2019s Home, and names no one', async () => {
    const r = await teamStuckFor(db, 'alex');
    expect(r.reasons.map((x) => [x.reason, x.people, x.whatHelps])).toEqual(stuckRows('No skill yet. Forking Match and explain cash breaks covers most of it'));
    expect(JSON.stringify(r)).not.toMatch(/Sarah|Mike|Priya/);
  });

  it('answers Alex from the tool, not the general reply, and no Lantern opens', async () => {
    const a = await fromHome('alex', Q);
    expect(a.tools).toEqual(['Read where people get stuck']);
    expect(a.text).toMatch(/^Across Operations this week, Lantern opened most for late or missing statements \(14 people\)\. A wait-until rule fixed it for 6 people\. The other reasons:\n- No access to the fund ledger, 9 people\. Ask IT/);
    expect(a.text).toMatch(/team totals, never anyone\u2019s name/);
    expect(a.text).not.toMatch(/I can explain the checks/);
    expect(a.kinds).not.toContain('lantern');
  });

  it('follows the fork and the feature, as the Home panel does', async () => {
    await chat.ensureCreditNoteSkill(db, 'mike', 1);
    expect((await fromHome('alex', Q)).text).toMatch(/Corporate action breaks with no skill, 6 people\. Mike forked Match corporate action breaks: feature it\./);
    await db.update(schema.demoState).set({ picks: { Operations: 'license' } });
    expect((await teamStuckFor(db, 'alex')).reasons[3].whatHelps).toBe('Mike forked Match corporate action breaks. Featured for Operations');
  });

  it('the live model has the same tool', async () => {
    const tools = readOnlyTools(db, 'alex');
    expect(await tools.whereStuck.execute!({}, { toolCallId: 'x', messages: [] } as never)).toEqual(await teamStuckFor(db, 'alex'));
  });

  it('is only the team question: her own run being stuck, or a question in a statement\u2019s chat, is not', async () => {
    for (const q of [Q, 'Where does the team get stuck?', 'Where are people struggling?', 'What is slowing the team down?']) expect(STUCK_ASK.test(q)).toBe(true);
    for (const q of ['Why is my run stuck?', 'Where is the run stuck?', 'Is the wire blocked?']) expect(STUCK_ASK.test(q)).toBe(false);
    const lark = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    await chat.sendInChat(db, 'sarah', 0, lark, { text: 'Why are people stuck on this statement?' });
    const r = (await replyToChat(db, 'sarah', lark))?.payload as { tools?: string[] } | undefined;
    expect(r?.tools ?? []).not.toContain('Read where people get stuck');
  });

  it('a lead\u2019s chat follows up about the team, and each follow-up has an answer', async () => {
    const a = await fromHome('alex', 'Hi');
    const sugg = suggestionsFor({ ...none, lead: true, lastAnswer: a.text, asked: ['Hi'] });
    expect(sugg).toEqual([Q, 'What did Tend learn this week?']);
    expect((await fromHome('alex', sugg[1])).tools).toEqual(['Read this week\u2019s skill changes']);
    // After asking one, the other is offered, not the runs he doesn't have.
    const b = await fromHome('alex', Q);
    expect(suggestionsFor({ ...none, lead: true, lastAnswer: b.text, asked: [Q] })).toEqual(['What did Tend learn this week?']);
    // Sarah and Mike keep theirs.
    expect(suggestionsFor({ ...none, lastAnswer: a.text, asked: ['Hi'] })).toEqual(['What can Tend do for cash breaks?', 'What did my last runs find?']);
  });
});
