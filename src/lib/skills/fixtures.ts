// Fixture output for the mock model: the reconciliation story in docs/SPEC-V2.md section 15. All names and numbers are made up.
import type { Draft, Finding, FindingStatus } from '@/lib/runner/types';
import type { CashLessons } from './lessons';

type Doc = { id: string; who: string; checks: [string, string, string, number | null, string, string | null][] };

const status = (s: string): FindingStatus => (s === 'esc' ? 'escalate' : (s as FindingStatus));

/** What Match and explain cash breaks finds on a statement, given the lessons its version has learned (`cashLessons`). */
export function findingsFixture(doc: Doc, learned: CashLessons): Finding[] {
  return doc.checks.map(([check, name, st, line, note, quote]) => {
    let f: Finding = { check, name, status: status(st), note, line, quote };
    if (doc.id === 'corvane' && check === 'fx' && learned.fx) f = { ...f, status: 'red', note: 'Not timing: Halden charged a $1,240 conversion fee (statement line 7). Book the fee and ask Halden to confirm it was agreed' };
    if (doc.id === 'corvane' && check === 'ssi' && learned.ssi) f = { ...f, status: 'escalate', note: 'New settlement instructions: routed to Treasury to verify by call-back before anything settles' };
    return f;
  });
}

const DRAFTS: Record<string, { to: string; subject: string; long: string; short: string }> = {
  larkspur: {
    to: 'Ravi Menon, Northbridge Custody',
    subject: 'Fund A: incoming wire NB-77120',
    short: 'Hi Ravi,\n\nOne open item on Fund A\u2019s 7 December cash statement:\n1. Incoming wire NB-77120 for $18,400 has no remitter. Could you send the sender\u2019s details?\n\nThe EUR/USD and dividend lines are explained on our side.\n\nThanks, Sarah',
    long: 'Hi Ravi,\n\nI hope you\u2019re well, and thank you for this morning\u2019s statement for Fund A. We have been through it line by line and nearly everything is in order on our side. There is, however, one item we were hoping you could help us with.\n\nThe incoming wire with reference NB-77120, for $18,400.00, doesn\u2019t show who sent it, and we don\u2019t have an expected receipt for that amount. Could you please send us the remitter\u2019s details so that we can match it?\n\nFor completeness, the EUR/USD settlement and the Larch Mining dividend are explained on our side and need nothing from you.\n\nMany thanks in advance for your help, and do let me know if you need anything further from us.\n\nKind regards,\nSarah',
  },
  corvane: {
    to: 'Tom Reyes, Halden Prime',
    subject: 'Fund A: 8 December cash statement',
    short: 'Hi Tom,\n\nTwo items on Fund A\u2019s 8 December statement:\n1. The EUR/USD conversion carries a $1,240 fee. Please confirm the rate and fee were agreed.\n2. Wire HP-30918 went to new settlement instructions. Our Treasury team will call you on the number we have on file to confirm.\n\nThanks, Sarah',
    long: 'Hi Tom,\n\nI hope you\u2019re well, and thank you for the 8 December statement for Fund A. We have been through it with the team and most of it is in order. There are, however, a couple of points we need to raise.\n\nFirst, the EUR/USD conversion carries a conversion fee of $1,240.00. Could you please confirm that the rate and the fee were agreed in advance?\n\nSecond, wire HP-30918 was sent to settlement instructions that differ from the ones we hold. Our Treasury team will call you on the number we have on file to confirm them.\n\nMany thanks for your help with this.\n\nKind regards,\nSarah',
  },
};

/** The custodian query the mock model writes. Short when the person's preferences ask for it. */
export function draftFixture(doc: { id: string; who: string }, short: boolean): Draft {
  const d = DRAFTS[doc.id] ?? DRAFTS.larkspur;
  return { to: d.to, subject: d.subject, body: short ? d.short : d.long };
}

/** Single-skill answers for chats that don't run a statement through a workflow. */
/** Single skills whose answer is a draft to send (from her own email), not an answer to check. */
export const DRAFT_SKILLS = new Set(['reply', 'email']);

export const CANNED: Record<string, { skill: string; title: string; body: string; next: [string, string] | null }> = {
  markup: { skill: 'markup', title: 'Northbridge positions, Fund A', body: 'The file lists 86 positions. 84 match the books. Two don\u2019t:\n\u2022 Larch Mining (LRCH): Northbridge shows 24,802 shares, we hold 12,401. The 2-for-1 split isn\u2019t booked yet.\n\u2022 Corvid Bank bonds: Northbridge shows $2,000,000, we show $1,500,000. Ask for the trade that added $500,000.', next: ['Draft a custodian query', 'reply'] },
  reply: { skill: 'reply', title: 'Draft query to Northbridge', body: 'Hi Ravi,\n\nTwo differences on Fund A\u2019s positions today:\n1. Corvid Bank bonds: you show $2,000,000 and we show $1,500,000. Could you send the trade behind the extra $500,000?\n2. Larch Mining: the split is in hand on our side.\n\nThanks, Sarah', next: null },
  replyNet: { skill: 'reply', title: 'Draft reply to Northbridge', body: 'Hi Ravi,\n\nThanks for coming back. We still can\u2019t match wire NB-77120 ($18,400): there\u2019s no expected receipt for it on our side. Could you ask the remitting bank for the sender and the reference they used?\n\nThanks, Sarah', next: null },
  replyHalyard: { skill: 'reply', title: 'Draft note to Halden Prime', body: 'Hi Tom,\n\nTreasury has confirmed your new settlement instructions by call-back, so wire HP-30918 is matched on our side.\n\nWe\u2019re still waiting on confirmation that the $1,240 conversion fee on the EUR/USD trade was agreed.\n\nThanks, Sarah', next: null },
  lanternQuery: { skill: 'reply', title: 'Draft query to Halden Prime', body: 'Hi Tom,\n\nWe haven\u2019t received Fund A\u2019s EUR statement for 8 December yet. Could you send it this morning?\n\nThanks, Sarah', next: null },
  clause: { skill: 'clause', title: 'Halden FX trade, 7 December', body: 'Settled. Trade FX-55102 (EUR 1,000,000 to USD) settled on 8 December, and Halden confirmed it the same day. Custodian reference HP-88120.', next: ['Reply to Priya', 'priya'] },
  priya: { skill: 'email', title: 'Reply to Priya', body: 'Hi Priya, yes: the Halden FX trade (FX-55102, EUR 1,000,000) settled on 8 December. Custodian reference HP-88120.', next: null },
  email: { skill: 'email', title: 'Draft nudge to Northbridge', body: 'Hi Ravi,\n\nFollowing up on the 2 December Larch Mining dividend I queried on Friday. It\u2019s still open on our side. Could you confirm the withholding rate this week?\n\nThanks, Sarah', next: null },
  ndaSable: { skill: 'nda', title: 'Northbridge Custody: Fund A cash statement', body: '11 matched, 1 explained.\n\u2022 The EUR/USD settlement is $95 short. Timing: the second leg settles tomorrow.\nEvery wire used the instructions on our list.', next: null },
  ndaClean: { skill: 'nda', title: 'Halden Prime: Fund A cash statement', body: 'All 12 lines matched. Opening and closing balances agree with the ledger, and every wire used the instructions on our list. Nothing to clear.', next: null },
  accrual: { skill: 'accrual', title: 'December tie-out, draft', body: '6 accounts tied out. 3 items left to explain:\n\u2022 Northbridge USD: $378 dividend withholding not booked\n\u2022 Halden USD: $1,240 FX conversion fee\n\u2022 Northbridge EUR: \u20ac85 custody fee booked twice\nA summary is ready for Rachel to review.', next: null },
  notes: { skill: 'notes', title: 'Meeting notes', body: 'Decisions: move the Halden FX fee question to the broker review. Owners: Sarah drafts the summary by Friday.', next: null },
  summarize: { skill: 'summarize', title: 'Summary', body: 'A short summary with the key points and open questions.', next: null },
};

/** Match and explain cash breaks v1.3, as it reads before this week's changes. The check ids keep live answers comparable with saved answers. */
export const NDA_CHECKS: [string, string][] = [
  ['opening', 'Opening balance'], ['subs', 'Subscriptions and redemptions'], ['trades', 'Trade settlements'], ['fx', 'FX settlements'],
  ['fees', 'Custody fees, financing and other fees'], ['income', 'Dividends and interest'], ['margin', 'Margin and collateral'], ['wires', 'Wires'],
  ['ssi', 'Settlement instructions unchanged'], ['dup', 'No duplicate entries'], ['closing', 'Closing balance'], ['stmts', 'All statements in'],
];
export const NDA_BODY_V3 = `---
name: match-explain-cash-breaks
description: Match every line on a custodian or prime broker cash statement to the fund's cash ledger, and explain each break with the likely fix. Use when the morning statements arrive.
not_for: breaks over $1M (escalate), or anything that moves cash
inputs_required: [the statement, the cash ledger, FX rates, settlement instruction list]
cleared_for: Cash statements and the fund ledger. Confidential data, not MNPI.
outcome_metric: hours to clear the morning's breaks
version: 1.3
---
# Match and explain cash breaks

1. Read the statement and run the checks below. Use these check ids exactly; leave out a check only if it can't apply to this statement.
${NDA_CHECKS.map(([id, name]) => `   - ${id}: ${name}`).join('\n')}
2. For each check, quote the statement line and mark it fine (matched), amber (a break you can explain) or red (a break you can't explain). Use escalate only when someone else must decide before anything settles. Use couldnt when an input is missing.
3. For every amber and red, say what to do: book an entry, wait for it to clear, or query the custodian.
4. List anything you couldn't check.

## Rules
- Call a break timing only if it clears within 2 business days.
- Dividends are matched net of withholding.
- Differences under $5 on an FX settlement count as fine.
- An entry booked twice is red: reverse one.
`;

type GoldenDoc = { id: string; fileName: string; who: string; vendorKind: string; po: string; title: string; lines: [number, string, string][]; checks: [string, string, string, number | null, string, string | null][] };

/** Small statements with answers the team agreed on. They are the saved answers every skill change is replayed against, and the live eval set. */
export const GOLDEN: GoldenDoc[] = [
  {
    id: 'g-dup', fileName: 'Saved_07_Northbridge_EUR_fee.pdf', who: 'Northbridge Custody', vendorKind: 'Custodian', po: 'Fund A EUR cash account', title: 'Northbridge EUR statement, duplicate fee (saved answer 07)',
    lines: [[1, 'Opening balance', 'Opening balance: \u20ac1,204,500.00'], [2, 'Custody fee', 'Custody fee, November: \u20ac85.00'], [3, 'Closing balance', 'Closing balance: \u20ac1,204,415.00'], [4, 'Account', 'Fund A EUR cash account at Northbridge Custody']],
    checks: [['opening', 'Opening balance', 'fine', 1, 'Matches the ledger', 'Opening balance: \u20ac1,204,500.00'], ['fees', 'Custody fees, financing and other fees', 'fine', 2, 'Matches the November fee', 'Custody fee, November: \u20ac85.00'], ['dup', 'No duplicate entries', 'red', 2, 'The \u20ac85 fee is booked twice in the ledger. Reverse one', 'Custody fee, November: \u20ac85.00'], ['closing', 'Closing balance', 'amber', 3, 'Differs by the duplicate fee', 'Closing balance: \u20ac1,204,415.00']],
  },
  {
    id: 'g-rate', fileName: 'Saved_12_Halden_FX_timing.pdf', who: 'Halden Prime', vendorKind: 'Prime broker', po: 'Fund A prime brokerage cash account', title: 'Halden statement, FX timing (saved answer 12)',
    lines: [[1, 'Opening balance', 'Opening balance: $7,100,000.00'], [2, 'FX conversion', 'FX conversion EUR 200,000.00 to USD at 1.0850, first leg: $108,500.00'], [3, 'Closing balance', 'Closing balance: $7,208,500.00'], [4, 'Note', 'Second leg value date 10 December']],
    checks: [['opening', 'Opening balance', 'fine', 1, 'Matches the ledger', 'Opening balance: $7,100,000.00'], ['fx', 'FX settlements', 'amber', 2, 'Second leg not yet settled. Timing: value date 10 December', 'first leg: $108,500.00'], ['closing', 'Closing balance', 'fine', 3, 'Matches the ledger after the open leg', 'Closing balance: $7,208,500.00']],
  },
  {
    id: 'g-north', fileName: 'Saved_03_Northbridge_clean.pdf', who: 'Northbridge Custody', vendorKind: 'Custodian', po: 'Fund A USD cash account', title: 'Northbridge USD statement, all matched (saved answer 03)',
    lines: [[1, 'Opening balance', 'Opening balance: $3,950,000.00'], [2, 'Securities settlements', 'Securities settlements, 12 items: net $-410,200.00'], [3, 'Outgoing wire', 'Outgoing wire to beneficiary account ending 4471: $50,000.00'], [4, 'Closing balance', 'Closing balance: $3,489,800.00']],
    checks: [['opening', 'Opening balance', 'fine', 1, 'Matches the ledger', 'Opening balance: $3,950,000.00'], ['trades', 'Trade settlements', 'fine', 2, '12 settlements, each matched', 'Securities settlements, 12 items'], ['ssi', 'Settlement instructions unchanged', 'fine', 3, 'Same instructions as our list', 'beneficiary account ending 4471'], ['closing', 'Closing balance', 'fine', 4, 'Matches the ledger', 'Closing balance: $3,489,800.00']],
  },
  {
    id: 'g-bank', fileName: 'Saved_19_Halden_new_SSI.pdf', who: 'Halden Prime', vendorKind: 'Prime broker', po: 'Fund A prime brokerage cash account', title: 'Halden statement, new instructions (saved answer 19)',
    lines: [[1, 'Opening balance', 'Opening balance: $6,400,000.00'], [2, 'Outgoing wire', 'Outgoing wire, ref HP-29001: $120,000.00. Beneficiary: Corvid Bank, account ending 7731'], [3, 'Closing balance', 'Closing balance: $6,280,000.00']],
    checks: [['opening', 'Opening balance', 'fine', 1, 'Matches the ledger', 'Opening balance: $6,400,000.00'], ['wires', 'Wires', 'fine', 2, 'Matches the wire booked yesterday', 'ref HP-29001: $120,000.00'], ['ssi', 'Settlement instructions unchanged', 'amber', 2, 'New instructions on this wire. Confirm with Treasury before matching', 'Corvid Bank, account ending 7731']],
  },
];

/** Settlements the ledger fixture knows about (read-only). invoice is the trade or wire reference; vendor is the counterparty. */
export const PAYMENTS = [
  { invoice: 'FX-55102', vendor: 'Halden Prime', amount: 1084960, paidOn: '8 December 2026', bankConfirmed: '8 December 2026', reference: 'HP-88120', run: 'EUR 1,000,000 to USD conversion' },
  { invoice: 'NB-77120', vendor: 'Northbridge Custody', amount: 18400, paidOn: '7 December 2026', bankConfirmed: 'not yet', reference: 'NB-77120', run: 'Incoming wire, remitter unknown' },
  { invoice: 'HP-30918', vendor: 'Halden Prime', amount: 250000, paidOn: '8 December 2026', bankConfirmed: '8 December 2026', reference: 'HP-30918', run: 'Outgoing wire to new instructions' },
];

/** What Match corporate action breaks finds on the Larch Mining split (kept checks from the cash skill, plus its own). */
export const LICENSE_CHECKS: [string, string, string, number | null, string, string | null][] = [
  ['event', 'Event is on the corporate actions calendar', 'fine', 3, 'Larch Mining 2-for-1 split is on the calendar for 8 December', 'Larch Mining Ltd (LRCH): 2-for-1 stock split'],
  ['dup', 'Not booked twice', 'fine', 2, 'CA-2207 hasn\u2019t been booked before', 'Notice CA-2207'],
  ['original', 'Position before the event matches', 'fine', 4, 'The books show 12,401 shares before the split', 'Fund A holding before the split: 12,401 shares'],
  ['amount', 'New quantity is right', 'fine', 4, '12,401 \u00d7 2 = 24,802 shares', 'After: 24,802 shares'],
  ['refund', 'Booked in the ledger', 'amber', 3, 'The split isn\u2019t booked yet, so positions break by 12,401 shares. Book it with effect from 8 December', 'effective 8 December 2026'],
  ['period', 'Cash in lieu', 'fine', 5, 'No fractions, so no cash to expect', 'No fractions: no cash in lieu'],
  ['curr', 'Account', 'fine', 6, 'Fund A custody account, as in the books', 'Fund A custody account at Northbridge Custody'],
];

export const LICENSE_BODY = `---
name: match-corporate-action-breaks
description: Match a corporate action notice against the fund's positions: the event, the position before and after, cash in lieu, and whether it is booked. Forked from Match and explain cash breaks.
not_for: corporate actions already booked
inputs_required: [the notice, the position before the event]
cleared_for: Custodian notices and the fund's books. Confidential data, not MNPI.
version: 1.1
---
# Match corporate action breaks

1. Read the notice and run these checks (ids exactly): event, dup, original, amount, refund, period, curr.
2. For each, quote the notice line and mark it fine, amber or red.
3. Kept from Match and explain cash breaks: duplicates, the account, quoting every line.
4. Added: the event is on the calendar; the position before and after; cash in lieu; whether it is booked.

## Rules
- Never book the corporate action: the person does it in the ledger.
- A split that isn't booked is amber until it is.
`;
