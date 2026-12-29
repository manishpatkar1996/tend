// The adoption engine (spec section 11): always exactly one next lesson, picked from signals in the person's work.
import { wfPath } from '@/lib/slugs';
// Lessons are done when their signal shows in the data (a run, a correction, an accepted fix), not when clicked.

export type LessonKind = 'Try' | 'Deepen' | 'Teach' | 'Expand' | 'Let go';
export type LessonDef = { n: number; title: string; kind: LessonKind; why: string };
export type Lesson = LessonDef & { done: number; action: { label: string; href?: string; taskId?: string } | null };

export const LESSONS: LessonDef[] = [
  { n: 1, title: 'Ask Tend about a break in chat', kind: 'Try', why: 'Ask in plain words: Tend answers from the statement and the ledger.' },
  { n: 2, title: 'Use @ to run a skill on one item', kind: 'Try', why: 'Type @ in any chat to run a workflow or one skill on the item in front of you.' },
  { n: 3, title: 'Open a line\u2019s sources before you accept', kind: 'Deepen', why: 'Every match quotes the statement line it came from. Checking one is the quickest way to see why you can trust it.' },
  { n: 4, title: 'Correct a result and say why', kind: 'Teach', why: 'When Tend gets a break wrong, change it. Your correction is how the skill gets better for everyone.' },
  { n: 5, title: 'Accept your first improvement', kind: 'Teach', why: 'Your correction became a fix to the skill. It was re-tested on your saved answers first.' },
  { n: 6, title: 'Turn spotted work into a workflow', kind: 'Expand', why: 'Tend saw work come in again and again with no skill. A fork of the cash skill covers most of it.' },
  { n: 7, title: 'Turn on Prepare ahead', kind: 'Let go', why: 'Tend runs Daily cash breaks as soon as statements land, up to your review, so it\u2019s ready when you are.' },
  { n: 8, title: 'Let one workflow run on its own', kind: 'Let go', why: 'Daily cash breaks has been accepted as is on most runs. On its own, statements are matched as they arrive.' },
];

export const LEVELS = ['Getting started', 'Trying it', 'Teaching it', 'Building with it', 'Letting go'] as const;
export const levelFor = (done: number) => LEVELS[done >= 8 ? 4 : done >= 6 ? 3 : done >= 4 ? 2 : done >= 1 ? 1 : 0];

export type LessonSignals = { day: number; ranToday: boolean; asked: boolean; usedAt: boolean; lastChat: string | null; corrected: boolean; improvementOpen: boolean; improvementAccepted: boolean; forked: boolean; prepareAhead: boolean; autoRun: boolean };

/** Which lessons are done, from the person's data. */
export function doneLessons(s: LessonSignals): Set<number> {
  const d = new Set<number>();
  if (s.asked) d.add(1);
  if (s.usedAt) d.add(2);
  if (s.ranToday || s.day > 0) d.add(3);
  if (s.corrected || s.improvementOpen || s.improvementAccepted) d.add(4);
  if (s.improvementAccepted) d.add(5);
  if (s.forked) d.add(6);
  if (s.prepareAhead) d.add(7);
  if (s.autoRun) d.add(8);
  return d;
}

const ACTION: Record<number, (s: LessonSignals) => Lesson['action']> = {
  1: (s) => (s.lastChat ? { label: 'Ask in the chat', href: `/chat/${s.lastChat}` } : { label: 'Start a chat', href: '/chat' }),
  2: () => ({ label: 'Try @ in a chat', href: '/chat' }),
  3: () => ({ label: 'Open the Northbridge statement', taskId: 'in-lark' }),
  4: (s) => (s.day === 1 ? { label: 'Open the Halden statement', taskId: 'in-corv' } : null),
  5: () => ({ label: 'See the fix', href: '#learned' }),
  6: (s) => (s.day >= 2 ? { label: 'Match the Larch Mining split', taskId: 'in-lic' } : { label: 'See spotted work', href: '/workflows' }),
  7: () => ({ label: 'Open Settings', href: wfPath('nda', '?tab=settings') }),
  8: () => null,
};

/** The next lesson: the first not done, in an order that follows the story (eligible, valuable, ready). */
export function nextLesson(s: LessonSignals): Lesson {
  const done = doneLessons(s);
  const order = s.day === 0 ? (s.ranToday ? [1, 2, 3] : [3, 1, 2]) : s.improvementOpen ? [5, 4, 6, 7, 8, 1, 2] : [4, 5, 6, 7, 8, 1, 2, 3];
  const n = order.find((x) => !done.has(x)) ?? LESSONS.find((l) => !done.has(l.n))?.n;
  if (!n) return { ...LESSONS[7], title: 'You let a workflow run on its own', why: 'All eight lessons done. New ones come from your work, less often.', done: done.size, action: null };
  // A correction becomes a fix overnight: until it's drafted there is nothing to accept yet, so say what happens next instead of pointing at an empty list.
  if (n === 5 && !s.improvementOpen && s.corrected) return { ...LESSONS[4], why: 'Tend drafts a fix from your correction overnight and re-tests it on your saved answers. It shows in What Tend learned tomorrow morning, for you to accept.', done: done.size, action: null };
  return { ...LESSONS[n - 1], done: done.size, action: ACTION[n](s) };
}
