/**
 * How a skill version's status reads on screen. Only a live version (or one that was live and has been replaced) is
 * something the skill learned: a version the night suggested stays `proposed` until it's accepted, and stays so after
 * Not now, so a screen that lists versions must say it isn't live rather than show it as learned.
 */
const LABEL: Record<string, string> = {
  live: 'Live',
  superseded: 'Earlier',
  proposed: 'Suggested, not live',
  held: 'Held: not applied',
  undone: 'Undone',
  checking: 'Being checked',
};

export function versionLabel(status: string) {
  return LABEL[status] ?? 'Not live';
}

/** Was this version ever the one every run used? */
export function wentLive(status: string) {
  return status === 'live' || status === 'superseded';
}
