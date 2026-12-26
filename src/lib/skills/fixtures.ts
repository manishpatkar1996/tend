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

/** Check a vendor invoice v1.3, as it reads before this week's changes. The check ids keep live answers comparable with keepers. */
export const NDA_CHECKS: [string, string][] = [
  ['vendor', 'Approved vendor'], ['entity', 'Billed to the right entity'], ['dup', 'Not a duplicate'], ['po', 'Matches a purchase order'],
  ['rate', 'Rates match the contract'], ['qty', 'Hours or quantities match the timesheet or delivery note'], ['math', 'Totals add up'], ['tax', 'Tax is right'],
  ['terms', 'Payment terms'], ['bank', 'Bank details unchanged'], ['extra', 'Extra charges'], ['period', 'Within the contract period'],
  ['curr', 'Currency'], ['approve', 'Who approves'], ['code', 'Cost center'],
];
export const NDA_BODY_V3 = `---
name: check-vendor-invoice
description: Check an incoming vendor invoice against the contract, purchase order and vendor record before it's approved. Use when an invoice arrives and someone asks whether it's OK to pay.
not_for: payroll, taxes, or invoices already paid
inputs_required: [the invoice, purchase order, timesheet or delivery note]
cleared_for: Vendor invoices and contracts. Confidential data, not MNPI.
outcome_metric: days from invoice received to approved
version: 1.3
---
# Check a vendor invoice

1. Read the invoice and run the checks below. Use these check ids exactly; leave out a check only if it can't apply to this invoice.
${NDA_CHECKS.map(([id, name]) => `   - ${id}: ${name}`).join('\n')}
2. For each check, quote the invoice line and mark it fine, amber or red. Use escalate only when someone else must decide before anything is paid. Use couldnt when an input is missing.
3. For every amber and red, say what to do: pay, hold the line, or ask the vendor.
4. List anything you couldn't check.

## Rules
- Rates: must match the contract or statement of work.
- Payment terms: pay on the contract's terms, not the invoice's.
- Delivery charges under $50 count as fine.
- Duplicate invoice numbers are red: never pay twice.
`;

type GoldenDoc = { id: string; fileName: string; who: string; vendorKind: string; po: string; title: string; lines: [number, string, string][]; checks: [string, string, string, number | null, string, string | null][] };

/** Small invoices with answers experts agreed on. They are the keepers every skill change is replayed against, and the live eval set. */
export const GOLDEN: GoldenDoc[] = [
  {
    id: 'g-dup', fileName: 'Golden_07_Kestrel_KS-1022.pdf', who: 'Kestrel Analytics', vendorKind: 'Data provider', po: 'PO-22750', title: 'Invoice KS-1022 from Kestrel Analytics (golden 07)',
    lines: [[1, 'Vendor', 'Kestrel Analytics Ltd'], [2, 'Bill to', 'Ashby Lane Capital US LLC'], [3, 'Invoice', 'Invoice number KS-1022. Invoice date 2 December 2026. Service period October 2026.'], [4, 'Purchase order', 'PO-22750'], [5, 'Services', 'Market data feed, October 2026: $7,480.00'], [6, 'Payment terms', 'Net 30']],
    checks: [['vendor', 'Approved vendor', 'fine', 1, 'Kestrel Analytics is in the vendor list', 'Kestrel Analytics Ltd'], ['entity', 'Billed to the right entity', 'fine', 2, 'Ashby Lane Capital US LLC', 'Ashby Lane Capital US LLC'], ['dup', 'Not a duplicate', 'red', 3, 'KS-1022 was already paid on 28 October. Don\u2019t pay it again', 'Invoice number KS-1022'], ['terms', 'Payment terms', 'fine', 6, 'Net 30, as contracted', 'Net 30']],
  },
  {
    id: 'g-rate', fileName: 'Golden_12_Pellucid_PE-551.pdf', who: 'Pellucid Research', vendorKind: 'Consultancy', po: 'PO-22817', title: 'Invoice PE-551 from Pellucid Research (golden 12)',
    lines: [[1, 'Vendor', 'Pellucid Research LLC'], [2, 'Bill to', 'Ashby Lane Capital US LLC'], [3, 'Invoice', 'Invoice number PE-551. Service period November 2026.'], [4, 'Services', 'Research support: 40 hours at $210/hour = $8,400.00'], [5, 'Contract rate', 'Statement of work rate: $180/hour'], [6, 'Payment terms', 'Net 30']],
    checks: [['vendor', 'Approved vendor', 'fine', 1, 'Pellucid Research is in the vendor list', 'Pellucid Research LLC'], ['rate', 'Rates match the contract', 'red', 4, '$210 an hour, but the contract rate is $180. Ask for a corrected invoice', '40 hours at $210/hour'], ['terms', 'Payment terms', 'fine', 6, 'Net 30, as contracted', 'Net 30']],
  },
  {
    id: 'g-north', fileName: 'Golden_03_Northwind_ND-2250.pdf', who: 'Northwind Data', vendorKind: 'Data provider', po: 'PO-22950', title: 'Invoice ND-2250 from Northwind Data (golden 03)',
    lines: [[1, 'Vendor', 'Northwind Data Inc.'], [2, 'Bill to', 'Ashby Lane Capital US LLC'], [3, 'Invoice', 'Invoice number ND-2250. Service period November 2026.'], [4, 'Services', 'Data feed, November 2026: $4,200.00'], [5, 'Remit to', 'Chase, account ending 1180, as on file'], [6, 'Payment terms', 'Net 30']],
    checks: [['vendor', 'Approved vendor', 'fine', 1, 'Northwind Data is in the vendor list', 'Northwind Data Inc.'], ['dup', 'Not a duplicate', 'fine', 3, 'ND-2250 hasn\u2019t been seen before', 'Invoice number ND-2250'], ['bank', 'Bank details unchanged', 'fine', 5, 'Same account as the vendor record', 'account ending 1180'], ['terms', 'Payment terms', 'fine', 6, 'Net 30, as contracted', 'Net 30']],
  },
  {
    id: 'g-bank', fileName: 'Golden_19_Sable_SB-310.pdf', who: 'Sable Office Supplies', vendorKind: 'Supplies', po: 'PO-22904', title: 'Invoice SB-310 from Sable Office Supplies (golden 19)',
    lines: [[1, 'Vendor', 'Sable Office Supplies Co.'], [2, 'Bill to', 'Ashby Lane Capital US LLC'], [3, 'Invoice', 'Invoice number SB-310. Invoice date 3 December 2026.'], [4, 'Goods', 'Office supplies: $1,240.00'], [5, 'Delivery', 'Delivery charge: $45.00'], [6, 'Remit to', 'Please pay our new account: First Republic, account ending 7731']],
    checks: [['vendor', 'Approved vendor', 'fine', 1, 'Sable Office Supplies is in the vendor list', 'Sable Office Supplies Co.'], ['extra', 'Extra charges', 'fine', 5, 'Delivery under $50 counts as fine', 'Delivery charge: $45.00'], ['bank', 'Bank details unchanged', 'amber', 6, 'New bank account. Confirm with the vendor before paying', 'Please pay our new account']],
  },
];

/** Payments the ERP fixture knows about (read-only). */
export const PAYMENTS = [
  { invoice: 'KS-1022', vendor: 'Kestrel Analytics', amount: 7480, paidOn: '28 October 2026', bankConfirmed: '29 October 2026', reference: 'PAY-87644', run: '28 October payment run' },
  { invoice: 'ND-2231', vendor: 'Northwind Data', amount: 4200, paidOn: '14 November 2026', bankConfirmed: '15 November 2026', reference: 'PAY-88120', run: '14 November payment run' },
  { invoice: 'BL-4398', vendor: 'Brightline Consulting', amount: 43200, paidOn: '30 November 2026', bankConfirmed: '1 December 2026', reference: 'PAY-88311', run: '30 November payment run' },
];

/** What Check a credit note finds on the Brightline credit note (9 invoice checks that apply, plus 3 of its own). */
export const LICENSE_CHECKS: [string, string, string, number | null, string, string | null][] = [
  ['vendor', 'Approved vendor', 'fine', 1, 'Brightline Consulting LLC is in the vendor list', 'Brightline Consulting LLC'],
  ['dup', 'Not a duplicate', 'fine', 2, 'CN-118 hasn\u2019t been seen before', 'Credit note CN-118'],
  ['original', 'Matches the original invoice', 'fine', 3, 'BL-4398 was paid on 30 November (PAY-88311), so there is something to credit', 'Credits invoice BL-4398'],
  ['amount', 'Amount is right', 'fine', 4, '5 hours at the $240 contract rate is $1,200', 'Credit of $1,200.00 for 5 hours billed twice'],
  ['refund', 'How the money comes back', 'amber', 5, 'Offset against the next payment: note it on Brightline\u2019s December invoice so it isn\u2019t missed', 'To be offset against your next payment'],
  ['period', 'Within the contract period', 'fine', 6, 'SOW 4 runs to June 2027', 'statement of work 4'],
  ['curr', 'Currency', 'fine', 4, 'USD, as contracted', '$1,200.00'],
];

export const LICENSE_BODY = `---
name: check-credit-note
description: Check a vendor credit note against the original invoice, the amount, and how the money comes back. Forked from Check a vendor invoice.
not_for: credit notes already applied
inputs_required: [the credit note, the original invoice]
cleared_for: Vendor credit notes. Confidential data, not MNPI.
version: 1.1
---
# Check a credit note

1. Read the credit note and run these checks (ids exactly): vendor, dup, original, amount, refund, period, curr.
2. For each, quote the credit note line and mark it fine, amber or red.
3. Kept from Check a vendor invoice: vendor, duplicates, contract period, currency.
4. Added: the original invoice exists and was paid; the amount matches the contract rate; how the money comes back.

## Rules
- Never apply a credit: the person does it in Coupa.
- A credit offset against a future payment is amber until it is noted on that invoice.
`;
