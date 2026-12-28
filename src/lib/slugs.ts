// Readable addresses for the seeded workflows and skills. Internal ids stay as they are (the data, tests and
// fixtures use them); the address bar shows the name. Workflows and skills people make keep their own ids.
const WF: Record<string, string> = {
  nda: 'daily-cash-breaks', stmt: 'position-breaks', payq: 'questions-from-the-desk',
  accr: 'month-end-cash-tie-out', lic: 'corporate-action-breaks', notes: 'weekly-aged-breaks-review',
};
const SKILL: Record<string, string> = {
  nda: 'match-and-explain-cash-breaks',
  reply: 'draft-a-custodian-query',
  markup: 'match-position-breaks',
  clause: 'look-up-a-settlement',
  accrual: 'tie-out-month-end-cash',
  summarize: 'summarize-a-document',
  email: 'draft-an-email',
  preclear: 'pre-clear-a-personal-trade',
  cashbreak: 'review-aged-breaks',
  weekly: 'draft-a-weekly-team-update',
  notes: 'summarize-meeting-notes',
  policy: 'answer-an-hr-policy-question',
  ddq: 'draft-a-due-diligence-answer',
  margin: 'explain-a-margin-call',
  quotes: 'check-broker-commissions',
  license: 'match-corporate-action-breaks',
};
const back = (m: Record<string, string>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k]));
const WF_BACK = back(WF), SKILL_BACK = back(SKILL);

/** The address of a workflow's page; `rest` is a query such as "?tab=settings". */
export const wfPath = (id: string, rest = '') => `/workflows/${WF[id] ?? id}${rest}`;
export const skillPath = (id: string, rest = '') => `/skills/${SKILL[id] ?? id}${rest}`;
/** From the address back to the id; old addresses with the id still work. */
export const wfId = (slug: string) => WF_BACK[slug] ?? slug;
export const skillId = (slug: string) => SKILL_BACK[slug] ?? slug;

/** The readable address for an old id address (/workflows/nda → /workflows/daily-cash-breaks), or null if it is already readable. */
export function canonical(pathname: string): string | null {
  const m = /^\/(workflows|skills)\/([^/]+)$/.exec(pathname);
  if (!m) return null;
  const slug = (m[1] === 'workflows' ? WF : SKILL)[m[2]];
  return slug ? `/${m[1]}/${slug}` : null;
}
