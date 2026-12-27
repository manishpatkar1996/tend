// The next lesson on Home: always exactly one (spec section 11). A simple picker for now; the adoption engine (M15)
// replaces it with signals, levels and dismissals. Lesson numbers follow the spec's first eight.

export type Lesson = { n: number; title: string; why: string; kind: 'Try' | 'Deepen' | 'Teach' | 'Expand' | 'Let go'; done: number; action: { label: string; href?: string; taskId?: string } | null };

export function nextLesson(o: { day: number; ranToday: boolean; lastChat: string | null; improvementOpen: boolean; improvementAccepted: boolean; forked: boolean; autoRun: boolean }): Lesson {
  if (o.autoRun) return { n: 8, title: 'You let a workflow run on its own', why: 'Daily cash breaks now matches statements as they arrive. You still review and clear every break.', kind: 'Let go', done: 8, action: null };
  if (o.improvementOpen) return { n: 5, title: 'Accept your first improvement', why: 'Your Tuesday correction became a fix to the cash skill. It was re-tested on your saved answers first.', kind: 'Teach', done: 4, action: { label: 'See the fix', href: '#learned' } };
  if (o.improvementAccepted && !o.forked) return { n: 6, title: 'Turn spotted work into a workflow', why: 'Tend saw corporate action breaks come in 6 times across Operations. Forking the cash skill covers most of it.', kind: 'Expand', done: 5, action: o.day >= 2 ? { label: 'Match the Larch Mining split', taskId: 'in-lic' } : { label: 'See spotted work', href: '/workflows' } };
  if (o.improvementAccepted) return { n: 8, title: 'Let one workflow run on its own', why: 'Daily cash breaks has been accepted as is on most runs. On its own, statements are matched as they arrive.', kind: 'Let go', done: 6, action: null };
  if (o.day >= 1) return { n: 4, title: 'Correct a result and say why', why: 'When Tend gets a break wrong, change it. Your correction is how the skill gets better for everyone.', kind: 'Teach', done: 3, action: o.day === 1 ? { label: 'Open the Halden statement', taskId: 'in-corv' } : null };
  if (o.ranToday) return { n: 1, title: 'Ask Tend about the open break', why: 'One wire on the Northbridge statement is still open. Ask in plain words: Tend answers from the statement and the ledger.', kind: 'Try', done: 1, action: o.lastChat ? { label: 'Ask in the chat', href: `/chat/${o.lastChat}` } : { label: 'Start a chat', href: '/chat' } };
  return { n: 3, title: 'Open a line\u2019s sources before you accept', why: 'Every match quotes the statement line it came from. Checking one is the quickest way to see why you can trust it.', kind: 'Deepen', done: 0, action: { label: 'Open the Northbridge statement', taskId: 'in-lark' } };
}
