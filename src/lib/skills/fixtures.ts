// Fixture output for the mock model, taken from the prototype (reference/prototype/app.js: NDAS, rowsFor, CANNED, draft text).
import type { Draft, Finding, FindingStatus } from '@/lib/runner/types';

type Doc = { id: string; who: string; checks: [string, string, string, number | null, string, string | null][] };

const status = (s: string): FindingStatus => (s === 'esc' ? 'escalate' : (s as FindingStatus));

/** What Check a vendor invoice finds on a document at a given version (the prototype's rowsFor). */
export function findingsFixture(doc: Doc, version: number): Finding[] {
  return doc.checks.map(([check, name, st, line, note, quote]) => {
    let f: Finding = { check, name, status: status(st), note, line, quote };
    if (doc.id === 'corvane' && check === 'rate' && version >= 4) f = { ...f, status: 'red', note: 'After-hours work needs written pre-approval under the contract, and the PO has none. Hold this $2,520 line and ask Halyard for the approval' };
    if (doc.id === 'corvane' && check === 'bank' && version >= 5) f = { ...f, status: 'escalate', note: 'New bank details: routed to Treasury to verify by phone before anything is paid' };
    return f;
  });
}

const DRAFTS: Record<string, { to: string; subject: string; long: string; short: string }> = {
  larkspur: {
    to: 'Dana Whitfield, Brightline Consulting',
    subject: 'Invoice BL-4471',
    short: 'Hi Dana,\n\nThanks for invoice BL-4471. Two things before we pay:\n1. Our contract terms are Net 30, so payment will go out on 31 December.\n2. Please send the receipts for the $1,850 travel line.\n\nThanks, Sarah',
    long: 'Hi Dana,\n\nI hope this email finds you well, and thank you for sending over invoice BL-4471. We have reviewed it carefully and we are broadly comfortable with it. There are, however, a couple of points we would like to raise before we process the payment.\n\nFirst, our contract terms are Net 30 rather than Net 15, so payment will be made on 31 December. Second, could you please send the receipts for the travel expenses of $1,850, as our statement of work requires them?\n\nPlease let me know if you would like to discuss.\n\nKind regards,\nSarah',
  },
  corvane: {
    to: 'Tom Reyes, Halyard Facilities',
    subject: 'Invoice HF-0917',
    short: 'Hi Tom,\n\nBefore we pay HF-0917:\n1. After-hours line ($2,520): please send the written pre-approval. We\u2019re holding it until then.\n2. Please send the November callout log.\n3. New bank details: our Treasury team will call you on the number we have on file to confirm.\n\nThanks, Sarah',
    long: 'Hi Tom,\n\nI hope you\u2019re well, and thank you for sending over invoice HF-0917. We have been through it with the team and most of it is in order. There are, however, a few points we need to raise before we can process the payment.\n\nFirst, the after-hours line of $2,520 needs written pre-approval under our contract, so we will hold that line until we receive it. Second, could you please send the November callout log? Third, our Treasury team will be in touch to confirm your new bank details.\n\nKind regards,\nSarah',
  },
};

/** The vendor email the mock model writes. Short when the person's preferences ask for it. */
export function draftFixture(doc: { id: string; who: string }, short: boolean): Draft {
  const d = DRAFTS[doc.id] ?? DRAFTS.larkspur;
  return { to: d.to, subject: d.subject, body: short ? d.short : d.long };
}

/** Single-skill answers for chats that don't run a document through a workflow (the prototype's CANNED). */
export const CANNED: Record<string, { skill: string; title: string; body: string; next: [string, string] | null }> = {
  markup: { skill: 'markup', title: 'Northwind Data statement, November', body: 'The statement lists 6 invoices. 4 match what we paid. Two don\u2019t:\n\u2022 ND-2231 ($4,200): we paid it on 14 November, but it shows as open. Send them the payment reference.\n\u2022 ND-2240 ($3,900): not in our system. Ask for a copy.', next: ['Email the vendor', 'reply'] },
  reply: { skill: 'reply', title: 'Draft email to Northwind Data', body: 'Hi Lena,\n\nThanks for the November statement. Two things:\n1. ND-2231 was paid on 14 November, bank reference PAY-88120.\n2. We don\u2019t have ND-2240 on file. Could you send a copy?\n\nThanks, Sarah', next: null },
  replyNet: { skill: 'reply', title: 'Draft email to Brightline', body: 'Hi Dana,\n\nOur contract with Brightline is Net 30, so BL-4471 will be paid on 31 December as usual. Happy to discuss early-payment terms at the renewal.\n\nThanks, Sarah', next: null },
  replyHalyard: { skill: 'reply', title: 'Draft email to Halyard Facilities', body: 'Hi Tom,\n\nTreasury has confirmed your new bank details, so HF-0917 will be paid on Net 30 to the new account.\n\nWe\u2019re holding the after-hours line ($2,520) until we receive the written pre-approval and the November callout log.\n\nThanks, Sarah', next: null },
  clause: { skill: 'clause', title: 'Kestrel, October invoice', body: 'Paid. Invoice KS-1022 ($7,480) went out in the 28 October payment run, and the bank confirmed it on 29 October. Bank reference PAY-87644.', next: ['Reply to Priya', 'priya'] },
  priya: { skill: 'email', title: 'Reply to Priya', body: 'Hi Priya, yes: Kestrel\u2019s October invoice (KS-1022, $7,480) was paid on 28 October. Bank reference PAY-87644.', next: null },
  email: { skill: 'email', title: 'Draft nudge to Pellucid Research', body: 'Hi Ravi,\n\nFollowing up on the corrected invoice for PE-551 that I asked for on Friday. Could you send it this week?\n\nThanks, Sarah', next: null },
  ndaSable: { skill: 'nda', title: 'Sable Office Supplies invoice', body: '14 fine, 1 Amber.\n\u2022 A $45 delivery charge isn\u2019t on the PO. Small: approve it as an exception, or ask Sable to remove it.\nThe delivery note matched, and the bank details are unchanged.', next: null },
  ndaClean: { skill: 'nda', title: 'Orion Data invoice', body: 'All 15 checks passed. $9,800 against PO-22750, same bank account, Net 30. Ready for your approval in the payment system.', next: null },
  accrual: { skill: 'accrual', title: 'December accruals, draft', body: '3 services received but not yet billed:\n\u2022 Brightline, December data engineering: about $41,000\n\u2022 Halyard, December cleaning: $12,000\n\u2022 Northwind Data, December feed: $4,200\nDraft entries are ready for Rachel to review.', next: null },
  notes: { skill: 'notes', title: 'Meeting notes', body: 'Decisions: renew Brightline for 12 months. Owners: Sarah drafts the renewal summary by Friday.', next: null },
  summarize: { skill: 'summarize', title: 'Summary', body: 'A short summary with the key points and open questions.', next: null },
};
