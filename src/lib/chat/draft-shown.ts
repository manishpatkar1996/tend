/**
 * Has the custodian query been drafted for the chat's latest run? A chat can hold more than one run: an accepted fix
 * re-runs the statement in the chat it was first matched in (`rerunWithLiveSkill`), with a new review. A draft shown
 * for the earlier run isn't the re-run's, so only a draft after the latest review counts. Messages in chat order.
 */
export function draftShown(msgs: { kind: string }[]) {
  const review = msgs.map((m) => m.kind).lastIndexOf('review');
  return msgs.some((m, i) => m.kind === 'draft' && i > review);
}

/** The messages since the latest review (all of them when there's none): what the chat's current run has added. */
export function sinceLatestReview<T extends { kind: string }>(msgs: T[]) {
  const review = msgs.map((m) => m.kind).lastIndexOf('review');
  return review < 0 ? msgs : msgs.slice(review + 1);
}
