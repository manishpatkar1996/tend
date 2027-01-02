// The adoption engine (spec section 11): always exactly one next lesson, picked from signals in the person's work.
import { wfPath } from '@/lib/slugs';
// Lessons are done when their signal shows in the data (a run, a correction, an accepted fix), not when clicked.

export type LessonKind = 'Try' | 'Deepen' | 'Teach' | 'Expand' | 'Let go';
export type LessonDef = { n: number; title: string; kind: LessonKind; why: string };
/** What the lesson's button does. A task button only works while the task is on Home (it hides once opened and belongs to one day),
 * so a lesson about a task also names the statement's chat to go back to (`chat`) and a link for when neither is there (`fallback`). */
export type LessonAction = { label: string; href?: string; taskId?: string; also?: { taskId: string; label: string }[]; chat?: { documentId: string; label: string }; fallback?: { label: string; href: string } };
export type Lesson = LessonDef & { done: number; action: LessonAction | null };
export type LessonButton = { label: string; taskId: string } | { label: string; href: string };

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

/** `reviewed`: she has reviewed a run (accepted, corrected or flagged it), not only started one. */
export type LessonSignals = { day: number; reviewed: boolean; asked: boolean; usedAt: boolean; lastChat: string | null; corrected: boolean; improvementOpen: boolean; improvementAccepted: boolean; forked: boolean; prepareAhead: boolean; autoRun: boolean };

/** Which lessons are done, from the person's data. */
export function doneLessons(s: LessonSignals): Set<number> {
  const d = new Set<number>();
  if (s.asked) d.add(1);
  if (s.usedAt) d.add(2);
  if (s.reviewed || s.day > 0) d.add(3);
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
  3: () => ({ label: 'Open the Northbridge statement', taskId: 'in-lark', chat: { documentId: 'larkspur', label: 'Open the Northbridge chat' } }),
  // Tuesday's Halden first; later in the week, a statement on Home she can still correct (Tuesday's review may be accepted
  // already), then the Halden chat, then a new chat to run one.
  4: (s) => (s.day >= 1 ? {
    label: 'Open the Halden statement', ...(s.day === 1 ? { taskId: 'in-corv' } : {}),
    // Thursday's matches Tend made on its own, Wednesday's, then the day's statements when On its own is off.
    also: [
      { taskId: 'rd-sab', label: 'Review the Halden match' }, { taskId: 'rd-kes-thu', label: 'Review the Northbridge match' }, { taskId: 'rd-kes', label: 'Review the Northbridge match' },
      { taskId: 'in-kes-thu', label: 'Open the Northbridge statement' }, { taskId: 'in-sab', label: 'Open the Halden statement' }, { taskId: 'in-kes', label: 'Open the Northbridge statement' },
    ],
    chat: { documentId: 'corvane', label: 'Open the Halden chat' },
    fallback: { label: 'Try it on a statement', href: '/chat' },
  } : null),
  5: () => ({ label: 'See the fix', href: '#learned' }),
  6: (s) => (s.day >= 2 ? { label: 'Match the Larch Mining split', taskId: 'in-lic', chat: { documentId: 'license', label: 'Open the Larch Mining chat' }, fallback: { label: 'Fork a skill', href: '/skills/new?fork=nda' } } : { label: 'See spotted work', href: '/workflows' }),
  7: () => ({ label: 'Open Settings', href: wfPath('nda', '?tab=settings') }),
  // On its own is a switch in the workflow's Settings (Home asks once, from Wednesday); before it's earned, Settings says why not yet.
  8: () => ({ label: 'Open Settings', href: wfPath('nda', '?tab=settings') }),
};

/** The button to show for a lesson's action: the task while it's on Home (or another that serves, from `also`), else the chat one from `also` is waiting in, else the chat already open for its statement, else a link. Null when there's nowhere to go. */
export function lessonButton(a: LessonAction | null, onHome: (taskId: string) => boolean, chatFor: (documentId: string) => string | null, openChat: (taskId: string) => string | null = () => null): LessonButton | null {
  if (!a) return null;
  if (a.taskId && onHome(a.taskId)) return { label: a.label, taskId: a.taskId };
  const other = a.also?.find((x) => onHome(x.taskId));
  if (other) return { label: other.label, taskId: other.taskId };
  // One that serves, opened from Today and not answered yet: the same item, in the chat it's waiting in. (The main task's own
  // chat is found by its statement below.)
  const open = a.also?.find((x) => openChat(x.taskId));
  if (open) return { label: open.label, href: `/chat/${openChat(open.taskId)}` };
  const chat = a.chat ? chatFor(a.chat.documentId) : null;
  if (chat) return { label: a.chat!.label, href: `/chat/${chat}` };
  if (a.href) return { label: a.label, href: a.href };
  return a.fallback ?? null;
}

/** The next lesson: the first not done, in an order that follows the story (eligible, valuable, ready). */
export function nextLesson(s: LessonSignals): Lesson {
  const done = doneLessons(s);
  const order = s.day === 0 ? (s.reviewed ? [1, 2, 3] : [3, 1, 2]) : s.improvementOpen ? [5, 4, 6, 7, 8, 1, 2] : [4, 5, 6, 7, 8, 1, 2, 3];
  const n = order.find((x) => !done.has(x)) ?? LESSONS.find((l) => !done.has(l.n))?.n;
  if (!n) return { ...LESSONS[7], title: 'You let a workflow run on its own', why: 'All eight lessons done. New ones come from your work, less often.', done: done.size, action: null };
  // A correction becomes a fix overnight: until it's drafted there is nothing to accept yet, so say what happens next instead of pointing at an empty list.
  if (n === 5 && !s.improvementOpen && s.corrected) return { ...LESSONS[4], why: 'Tend drafts a fix from your correction overnight and re-tests it on your saved answers. It shows in What Tend learned tomorrow morning, for you to accept.', done: done.size, action: null };
  return { ...LESSONS[n - 1], done: done.size, action: ACTION[n](s) };
}
