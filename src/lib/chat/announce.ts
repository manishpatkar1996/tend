import type { Finding, FindingStatus } from '@/lib/runner/types';
import { CANNED } from '@/lib/skills/fixtures';

/**
 * What a screen reader hears when the chat adds cards after a button press. The streamed answer is a live region of its
 * own, and a Lantern opened by hand takes focus, but the review, the saved answer, a single skill's answer, the draft and
 * a Lantern that opens by itself on a stuck run were silent: focus moved to the next button and nothing said why.
 * Returns one line for everything just added (or '' for nothing worth saying).
 */
export type Added = { kind: string; payload: Record<string, unknown> };
export type AnnounceNames = {
  /** Who a document is from ("Northbridge Custody"), by document id. */
  who: (docId: string) => string | undefined;
  /** A skill's name, by id. */
  skill: (skillId: string) => string | undefined;
  /** The chat was waiting on a streamed answer before this update: that answer was already read out as it came in. */
  streamed: boolean;
};

const first = (text: string) => {
  const s = text.trim().split(/(?<=[.?!])\s/)[0] ?? '';
  return s.length > 200 ? `${s.slice(0, 197)}\u2026` : s;
};

export function reviewCounts(findings: Finding[], edits: Record<string, FindingStatus>) {
  const c = { fine: 0, amber: 0, red: 0, escalate: 0 };
  for (const f of findings) {
    const st = edits[f.check] ?? f.status;
    c[st === 'couldnt' ? 'amber' : st]++;
  }
  return c;
}

function line(m: Added, n: AnnounceNames): string | null {
  const p = m.payload;
  switch (m.kind) {
    case 'review': {
      const c = reviewCounts((p.findings as Finding[]) ?? [], (p.edits as Record<string, FindingStatus>) ?? {});
      const what = p.skillId === 'license' ? 'corporate action' : 'statement';
      const who = n.who(String(p.docId ?? ''));
      return `${who ? `${who} ${what}` : `The ${what}`}${p.rerun ? ', re-run' : ''} is matched: ${c.fine} matched, ${c.amber} explained, ${c.red} open${c.escalate ? `, ${c.escalate} escalated` : ''}. It waits for your review.`;
    }
    case 'wrap': {
      const items = (p.items as { t: string }[] | undefined) ?? [];
      return items.length ? `What I took from this chat: ${items.map((x) => x.t.replace(/\.$/, '')).join('; ')}.` : null;
    }
    case 'draft': return `Draft query to ${p.who}. Not sent.`;
    case 'canned': {
      if (p.ok || p.wrong) return null;
      const k = CANNED[String(p.key)] ?? CANNED.summarize;
      const by = n.skill(k.skill);
      return `${by ? `${by} answered` : 'Answer ready'}: ${k.title}. Accept it, or mark it Not right.`;
    }
    case 'lantern': {
      // Opened by hand, Lantern takes focus and is read as it opens; closed ones say nothing new.
      if (p.dismissed || p.trigger === 'asked') return null;
      return `Lantern opened beside the chat. ${p.head ?? 'This run got stuck'}. ${first(String(p.happened ?? ''))}`;
    }
    case 'form': return p.done ? null : 'Two quick questions before I match it.';
    case 'inputs': return `Checking the inputs. ${first(String(p.note ?? ''))}`;
    case 'esc': return 'Routed to Treasury. Nothing was paid or sent.';
    case 'note': return p.text ? first(String(p.text)) : null;
    case 'wfstart': return p.picked ? null : 'Running Daily cash breaks. Which statement?';
    case 'wrongskill': return 'This is a corporate action, not a cash statement. Match and explain cash breaks isn\u2019t meant for it.';
    case 'forked': return 'Match corporate action breaks v1.1 now does step 2 in your Corporate action breaks workflow.';
    case 'how': return 'For cash breaks, three skills fit.';
    // A streamed answer was read as it came in, and an error is an alert of its own. A fixed answer (no stream) wasn't.
    case 'assistant': return p.error || n.streamed || !p.text ? null : first(String(p.text));
    default: return null;
  }
}

export function announceAdded(added: Added[], names: AnnounceNames): string {
  return added.map((m) => line(m, names)).filter((x): x is string => !!x).join(' ');
}
