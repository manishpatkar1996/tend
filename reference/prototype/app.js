import { html, render, useState, useEffect, useRef } from 'https://cdn.jsdelivr.net/npm/htm@3.1.1/preact/standalone.module.js';

/* ---------- icons ---------- */
const P = {
  leaf: 'M5 21c0-9 5-15 15-16-1 10-7 15-15 16Zm0 0 8-8',
  plus: 'M12 5v14M5 12h14',
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  mem: 'M9 4a3 3 0 0 0-3 3v1a3 3 0 0 0 0 6v1a3 3 0 0 0 6 0V4H9Zm6 0a3 3 0 0 1 3 3v1a3 3 0 0 1 0 6v1a3 3 0 0 1-6 0',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  clip: 'M20 11 12 19a5 5 0 0 1-7-7l8-8a3.5 3.5 0 0 1 5 5l-8 8a2 2 0 0 1-3-3l7-7',
  send: 'M12 19V5M5 12l7-7 7 7',
  file: 'M14 3H6v18h12V7zM14 3v4h4',
  check: 'M5 12l5 5L20 7',
  moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10Z',
  flag: 'M5 21V4h11l-2 4 2 4H5',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  spark: 'M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3',
  shield: 'M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  x: 'M6 6l12 12M18 6 6 18',
  users: 'M16 19a4 4 0 0 0-8 0M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 19a3 3 0 0 0-3-3M17 9a2 2 0 1 0 0-.1',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  chat: 'M5 5h14v10H9l-4 4z',
  cal: 'M5 6h14v14H5zM5 10h14M9 4v4M15 4v4',
  flow: 'M5 6h6v4H5zM13 14h6v4h-6zM8 10v4h5'
};
const I = (n) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${P[n]}/></svg>`;

/* ---------- sample data (made up) ---------- */
const USERS = {
  sarah: { name: 'Sarah Chen', first: 'Sarah', role: 'Operations analyst', ini: 'SC' },
  mike: { name: 'Mike Russo', first: 'Mike', role: 'Senior operations analyst', ini: 'MR' },
  alex: { name: 'Alex Morgan', first: 'Alex', role: 'Core AI PM', ini: 'AM' }
};
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday'];

/* Internal keys kept from the first build: larkspur = Monday's invoice, corvane = Tuesday's, license = Wednesday's credit note. Skill id 'nda' = Check a vendor invoice. */
const NDAS = {
  larkspur: {
    file: 'Brightline_Invoice_BL-4471.pdf', who: 'Brightline Consulting', kind: 'Consultancy', doc: 'invoice', po: 'PO-22817, data engineering (SOW 4)',
    title: 'Invoice BL-4471 from Brightline Consulting LLC',
    clauses: [
      [1, 'Vendor', 'Brightline Consulting LLC, 410 Market Street, Boston, MA 02110'],
      [2, 'Bill to', 'Ashby Lane Capital US LLC, Accounts Payable'],
      [3, 'Invoice', 'Invoice number BL-4471. Invoice date 1 December 2026. Service period November 2026.'],
      [4, 'Purchase order', 'PO-22817'],
      [5, 'Services', 'Data engineering, November 2026: 180 hours at $240/hour = $43,200.00'],
      [6, 'Expenses', 'Travel expenses: $1,850.00'],
      [7, 'Tax', 'Sales tax 0% (professional services)'],
      [8, 'Total', 'Total due: $45,050.00 USD'],
      [9, 'Payment terms', 'Net 15'],
      [10, 'Remit to', 'Bank of America, account ending 2290'],
      [11, 'Contract', 'Under master services agreement MSA-2025-031, statement of work 4']
    ],
    rows: [
      ['vendor', 'Approved vendor', 'fine', 1, 'Brightline Consulting LLC is in the vendor list', 'Brightline Consulting LLC'],
      ['entity', 'Billed to the right entity', 'fine', 2, 'Ashby Lane Capital US LLC', 'Ashby Lane Capital US LLC'],
      ['dup', 'Not a duplicate', 'fine', 3, 'BL-4471 hasn\u2019t been seen before', 'Invoice number BL-4471'],
      ['po', 'Matches a purchase order', 'fine', 4, 'PO-22817, $60,000 left on it', 'PO-22817'],
      ['rate', 'Rates match the contract', 'fine', 5, '$240 an hour, as in SOW 4', '180 hours at $240/hour'],
      ['qty', 'Hours match the timesheet', 'fine', 5, '180 hours, matches the approved November timesheet', '180 hours'],
      ['math', 'Totals add up', 'fine', 8, 'Lines add up to $45,050', '$45,050.00'],
      ['tax', 'Tax is right', 'fine', 7, 'No tax on professional services', 'Sales tax 0%'],
      ['terms', 'Payment terms', 'amber', 9, 'Net 15, but the contract says Net 30. Pay on day 30', 'Net 15'],
      ['bank', 'Bank details unchanged', 'fine', 10, 'Same account as the vendor record', 'account ending 2290'],
      ['extra', 'Extra charges', 'amber', 6, 'Travel isn\u2019t on the PO. SOW 4 allows it with receipts: ask for them', 'Travel expenses: $1,850.00'],
      ['period', 'Within the contract period', 'fine', 3, 'November 2026; SOW 4 runs to June 2027', 'Service period November 2026'],
      ['curr', 'Currency', 'fine', 8, 'USD, as contracted', 'USD'],
      ['approve', 'Who approves', 'fine', null, 'Under $50,000: your approval is enough', null],
      ['code', 'Cost center', 'fine', null, 'Technology, cost center 4120, from the PO', null]
    ]
  },
  corvane: {
    file: 'Halyard_Invoice_HF-0917.pdf', who: 'Halyard Facilities', kind: 'Facilities services', doc: 'invoice', po: 'PO-22904, office cleaning and maintenance',
    title: 'Invoice HF-0917 from Halyard Facilities Services, Inc.',
    clauses: [
      [1, 'Vendor', 'Halyard Facilities Services, Inc., 88 Pier Road, Jersey City, NJ 07302'],
      [2, 'Bill to', 'Ashby Lane Capital US LLC, Accounts Payable'],
      [3, 'Invoice', 'Invoice number HF-0917. Invoice date 30 November 2026. Service period November 2026.'],
      [4, 'Purchase order', 'PO-22904'],
      [5, 'Monthly fee', 'Cleaning and maintenance, November: fixed monthly fee $12,000.00'],
      [6, 'After-hours work', 'After-hours callouts: 14 hours at $180/hour (1.5 \u00d7 standard rate) = $2,520.00'],
      [7, 'Supplies', 'Cleaning supplies: $1,900.00. Sales tax on supplies: $168.63'],
      [8, 'Total', 'Total due: $16,588.63 USD'],
      [9, 'Payment terms', 'Net 30'],
      [10, 'Remit to', 'Please note our new bank details: First Harbor Bank, account ending 7714'],
      [11, 'Support', 'Hours as per the attached November callout log']
    ],
    rows: [
      ['vendor', 'Approved vendor', 'fine', 1, 'Halyard Facilities Services is in the vendor list', 'Halyard Facilities Services, Inc.'],
      ['entity', 'Billed to the right entity', 'fine', 2, 'Ashby Lane Capital US LLC', 'Ashby Lane Capital US LLC'],
      ['dup', 'Not a duplicate', 'fine', 3, 'HF-0917 hasn\u2019t been seen before', 'Invoice number HF-0917'],
      ['po', 'Matches a purchase order', 'fine', 4, 'PO-22904, monthly fee $12,000', 'PO-22904'],
      ['rate', 'Rates match the contract', 'fine', 6, '$180 an hour after hours, 1.5 \u00d7 the $120 contract rate', '14 hours at $180/hour'],
      ['qty', 'Hours match the callout log', 'amber', 11, 'Couldn\u2019t confirm: the callout log wasn\u2019t attached', 'as per the attached November callout log'],
      ['math', 'Totals add up', 'fine', 8, 'Lines add up to $16,588.63', '$16,588.63'],
      ['tax', 'Tax is right', 'fine', 7, 'Tax on supplies only, at 8.875%', 'Sales tax on supplies: $168.63'],
      ['terms', 'Payment terms', 'fine', 9, 'Net 30, as contracted', 'Net 30'],
      ['bank', 'Bank details unchanged', 'amber', 10, 'New bank account. Confirm with the vendor before paying', 'Please note our new bank details'],
      ['extra', 'Extra charges', 'fine', 7, 'Supplies are within the PO', 'Cleaning supplies: $1,900.00'],
      ['period', 'Within the contract period', 'fine', 3, 'November 2026; contract runs to March 2027', 'Service period November 2026'],
      ['curr', 'Currency', 'fine', 8, 'USD, as contracted', 'USD'],
      ['approve', 'Who approves', 'fine', null, 'Under $50,000: your approval is enough', null],
      ['code', 'Cost center', 'fine', null, 'Facilities, cost center 2300, from the PO', null]
    ],
    couldnt: ['The November callout log is mentioned on the invoice but wasn\u2019t attached, so the 14 after-hours hours couldn\u2019t be checked.']
  }
};

NDAS.license = {
  file: 'Brightline_Credit_Note_CN-118.pdf', who: 'Brightline', kind: 'Credit note', doc: 'credit note',
  title: 'Credit note CN-118 from Brightline Consulting LLC',
  clauses: [
    [1, 'Vendor', 'Brightline Consulting LLC'],
    [2, 'Credit note', 'Credit note CN-118, dated 9 December 2026'],
    [3, 'Against invoice', 'Credits invoice BL-4398 (October 2026)'],
    [4, 'Amount', 'Credit of $1,200.00 for 5 hours billed twice'],
    [5, 'Refund method', 'To be offset against your next payment'],
    [6, 'Contract', 'MSA-2025-031, statement of work 4']
  ],
  rows: []
};

const NDA_BODY = `---
name: check-vendor-invoice
description: Check an incoming vendor invoice against the contract, purchase order and vendor record before it's approved. Use when an invoice arrives and someone asks whether it's OK to pay.
not_for: payroll, taxes, or invoices already paid
inputs_required: [the invoice, purchase order, timesheet or delivery note]
allowed_tools: [read_document, search_vendor_record, search_purchase_orders, ask_user, route, cite_check]
cleared_for: Vendor invoices and contracts. Confidential data, not MNPI.
outcome_metric: days from invoice received to approved
version: 1.3
---
# Check a vendor invoice

1. Read the invoice and run the 15 checks.
2. For each check, quote the invoice line and mark it fine, Amber or Red.
3. For every Amber and Red, say what to do: pay, hold the line, or ask the vendor.
4. List anything you couldn't check.

## Rules
- Rates: must match the contract or statement of work.
- Payment terms: pay on the contract's terms, not the invoice's.
- After-hours or overtime: needs written pre-approval.   <- added in v1.4
- Changed bank details: never pay until verified.
...`;

const mkSkills = () => ([
  { id: 'nda', name: 'Check a vendor invoice', desc: "Check an incoming vendor invoice against the contract, purchase order and vendor record before it's approved. Use when an invoice arrives and someone asks whether it's OK to pay.", team: 'Operations', cleared: 'Vendor invoices and contracts. Confidential data, not MNPI.', approval: false, v: 3, uses: 64, accept: 81, keepers: 20, expert: 20, pick: 94, outcome: 'Days from invoice received to approved', notFor: 'Payroll, taxes, or invoices already paid', inputs: 'the invoice, purchase order, timesheet or delivery note', body: NDA_BODY,
    timeline: [
      { v: 3, when: 'Last Thursday', src: 'Manual edit by Alex', change: 'Added the duplicate-invoice check', check: 'Checked against 20 expert invoices: all still right' },
      { v: 2, when: '2 weeks ago', src: 'Overnight, from 3 people\u2019s edits', change: 'Delivery charges under $50 count as fine', check: 'Checked against 18 past answers: all still right' },
      { v: 1, when: '3 weeks ago', src: 'Created by Alex from the accounts payable checklist', change: 'First version with 13 checks', check: 'Checked against 20 expert invoices' }
    ] },
  { id: 'reply', name: 'Email the vendor', desc: 'Turn a checked invoice or statement into a short email to the vendor. Drafts only; never sends.', team: 'Operations', cleared: 'Emails to vendors. Drafts only.', approval: false, v: 2, uses: 41, accept: 74, keepers: 14, pick: 91, outcome: 'Edits per draft', notFor: 'Anything that commits the firm to pay', inputs: 'a checked invoice or statement, recipient', timeline: [{ v: 2, when: 'Last week', src: 'Overnight, from 2 people\u2019s edits', change: 'Lists each ask with the invoice line', check: 'Checked against 12 past answers: all still right' }, { v: 1, when: '3 weeks ago', src: 'Created by Alex', change: 'First version', check: 'Not yet checked' }] },
  { id: 'markup', name: 'Match a vendor statement', desc: "Compare a vendor's monthly statement with what we've paid and list what doesn't match.", team: 'Operations', cleared: 'Vendor statements and payment records.', approval: false, v: 1, uses: 9, accept: 78, keepers: 6, pick: 88, outcome: 'Minutes per statement', notFor: 'Bank statements', inputs: 'the vendor statement', timeline: [{ v: 1, when: '10 days ago', src: 'Forked from Check a vendor invoice by Priya', change: 'First version', check: 'Checked against 6 past answers' }] },
  { id: 'clause', name: 'Look up a payment', desc: 'Find whether and when a vendor invoice was paid, with the payment run and bank reference.', team: 'Operations', cleared: 'Payment runs and bank confirmations.', approval: false, v: 2, uses: 27, accept: 80, keepers: 15, pick: 89, outcome: 'Minutes to answer a payment question', notFor: 'Changing or stopping a payment', inputs: 'vendor, invoice number or month', timeline: [{ v: 2, when: 'Last week', src: 'Overnight, from 2 people\u2019s edits', change: 'Shows the bank reference next to each payment', check: 'Checked against 15 past answers: all still right' }] },
  { id: 'accrual', name: 'Draft month-end accruals', desc: 'List services received but not yet billed, and draft the accrual entries for review.', team: 'Operations', cleared: 'Purchase orders and receipts.', approval: false, v: 1, uses: 11, accept: 72, keepers: 5, pick: 85, outcome: 'Hours to close accruals', notFor: 'Posting entries to the ledger', inputs: 'month, cost centers', timeline: [{ v: 1, when: 'Last month', src: 'Created by Tom by describing it', change: 'First version', check: 'Checked against 5 past answers' }] },
  { id: 'summarize', name: 'Summarize a document', desc: 'Short summary of any document with the key points and open questions.', team: 'Everyone', cleared: 'Internal documents. Not MNPI.', approval: false, v: 4, uses: 64, accept: 69, keepers: 20, pick: 71, outcome: 'Time to first draft', notFor: '', inputs: 'a document', timeline: [{ v: 4, when: 'Last week', src: 'Manual edit by Alex', change: 'Shorter default length', check: 'Checked against 20 past answers: all still right' }] },
  { id: 'email', name: 'Draft an email', desc: 'Draft an email in your style from a few notes.', team: 'Everyone', cleared: 'Internal and external email drafts.', approval: false, v: 2, uses: 47, accept: 72, keepers: 20, pick: 90, outcome: 'Edits per draft', notFor: 'Messages that commit the firm', inputs: 'notes, recipient', timeline: [{ v: 2, when: '2 weeks ago', src: 'Overnight', change: 'Uses your references for tone', check: 'Checked against 20 past answers: all still right' }] },
  { id: 'preclear', name: 'Pre-clear a personal trade', desc: 'Check a personal trade request against the restricted list and holding period, citing the rule.', team: 'Compliance', cleared: 'Your own trade requests.', approval: true, v: 3, uses: 30, accept: 85, keepers: 20, pick: 97, outcome: 'Minutes to pre-clearance answer', notFor: 'Firm trading', inputs: 'ticker, side, size', timeline: [{ v: 3, when: 'Last week', src: 'Approved change, from Compliance', change: 'Holding period stated in days', check: 'Checked against 20 expert cases: all still right' }] },
  { id: 'cashbreak', name: 'Explain a cash break', desc: 'Explain why a cash or settlement break happened and propose the likely fix.', team: 'Operations', cleared: 'Ledger and statement data.', approval: false, v: 5, uses: 52, accept: 77, keepers: 20, pick: 93, outcome: 'Hours to resolve a break', notFor: 'Breaks over $1M (escalate)', inputs: 'break record, ledger lines, statement', timeline: [{ v: 5, when: '4 days ago', src: 'Overnight, from 4 people\u2019s edits', change: 'FX tolerance 5 bps', check: 'Checked against 20 past answers: all still right' }] },
  { id: 'weekly', name: 'Draft a weekly team update', desc: 'Turn rough notes into wins, risks and asks under 200 words.', team: 'Everyone', cleared: 'Internal notes.', approval: false, v: 1, uses: 6, accept: 83, keepers: 2, pick: 86, outcome: 'Minutes to send', notFor: '', inputs: 'your notes', isNew: true, timeline: [{ v: 1, when: 'Yesterday', src: 'Created by Alex by describing it', change: 'First version', check: 'Not yet checked: needs 3 keepers' }] },
  { id: 'notes', name: 'Summarize meeting notes', desc: 'Turn rough notes or a transcript into decisions, owners and next steps.', team: 'Everyone', cleared: 'Internal meetings. Not MNPI.', approval: false, v: 3, uses: 58, accept: 76, keepers: 20, pick: 92, outcome: 'Minutes to send notes', notFor: 'Board or investment committee minutes', inputs: 'notes or transcript', timeline: [{ v: 3, when: '5 days ago', src: 'Manual edit by Alex', change: 'Owners listed first', check: 'Checked against 20 past answers: all still right' }] },
  { id: 'policy', name: 'Answer an HR policy question', desc: 'Answer questions about leave, travel and expenses from the current HR policies, citing the section.', team: 'HR', cleared: 'Published HR policies.', approval: true, v: 4, uses: 44, accept: 82, keepers: 20, pick: 95, outcome: 'Tickets to HR avoided', notFor: 'Individual cases or complaints', inputs: 'your question', timeline: [{ v: 4, when: 'Last week', src: 'Approved change, from HR', change: 'Travel policy updated for 2027', check: 'Checked against 20 expert cases: all still right' }] },
  { id: 'ddq', name: 'Draft a due diligence answer', desc: 'Draft answers to investor due diligence questions from approved past responses.', team: 'Compliance', cleared: 'Approved DDQ library. Not MNPI.', approval: true, v: 2, uses: 12, accept: 71, keepers: 10, pick: 87, outcome: 'Hours per questionnaire', notFor: 'Questions about live positions', inputs: 'the question, fund', timeline: [{ v: 2, when: '2 weeks ago', src: 'Approved change, from Compliance', change: 'Cites the source answer', check: 'Checked against 10 expert cases: all still right' }] },
  { id: 'margin', name: 'Explain a margin call', desc: 'Explain why a margin call came in and what changed since yesterday.', team: 'Operations', cleared: 'Margin and collateral data.', approval: false, v: 2, uses: 26, accept: 79, keepers: 18, pick: 90, outcome: 'Minutes to explain a call', notFor: 'Disputes with counterparties', inputs: 'call notice, positions', timeline: [{ v: 2, when: '6 days ago', src: 'Overnight, from 3 people\u2019s edits', change: 'Shows FX moves separately', check: 'Checked against 18 past answers: all still right' }] },
  { id: 'quotes', name: 'Compare vendor quotes', desc: 'Lay two or more vendor quotes side by side: price, terms, renewal and gaps.', team: 'Operations', cleared: 'Vendor quotes. Confidential data, not MNPI.', approval: false, v: 1, uses: 8, accept: 75, keepers: 6, pick: 84, outcome: 'Hours per vendor decision', notFor: 'Signed contracts', inputs: 'the quotes', timeline: [{ v: 1, when: '2 weeks ago', src: 'Created by Tom by describing it', change: 'First version', check: 'Checked against 6 past answers' }] }
]);

const seed = () => ({
  persona: 'sarah', view: 'onboard', onboarded: { sarah: false, mike: true, alex: true },
  ob: { step: 0, scan: 0, src: { email: true, chats: true, docs: true, cal: true }, wf: { notes: false }, added: [], tk: { nda: true, reply: true, clause: true, markup: true, accrual: true, summarize: true, notes: true } },
  wfExtra: {}, addingTo: null, wfId: 'nda', wfSugDone: [], wfCustom: {}, wfSrc: {}, wfInputs: {}, wfPropState: {}, runOpen: null, wfDraft: null,
  access: { outlook: true, teams: true, sharepoint: true, coupa: false, erp: true, cal: true },
  wfPrefs: { nda: [{ t: 'Pay on the contract\u2019s terms, not the invoice\u2019s', src: 'You said it', when: '2 weeks ago' }], payq: [{ t: 'Reply in the same Teams thread', src: 'Learned from 4 answers', when: 'Last week' }] },
  toolkit: ['nda', 'reply', 'summarize', 'email'], chatId: null, skillId: 'nda', skillTab: 'overview', day: 0,
  doc: null, skills: mkSkills(), chats: [
    { id: 'm1', user: 'mike', title: 'Northwind Data invoice', nda: null, day: -1, msgs: [{ id: 1, k: 'u', text: 'Can you check this invoice from Northwind?' }, { id: 2, k: 'a', text: 'Checked with Check a vendor invoice v1.3: 14 fine, 1 Amber. Accepted.' }] },
    { id: 'x1', user: 'alex', title: 'Weekly update for Core AI', nda: null, day: -1, msgs: [{ id: 1, k: 'u', text: 'Turn these notes into my weekly update.' }, { id: 2, k: 'a', text: 'Drafted with Draft a weekly team update v1.1. You edited one line and accepted.' }] }
  ],
  memory: {
    sarah: {
      work: [
        { t: 'Operations analyst; checks and approves vendor invoices', src: 'From your role', when: 'Setup', st: 'ok', used: 41 },
        { t: 'Reports to Rachel Kim, Head of Operations', src: 'You said it', when: '3 weeks ago', st: 'ok', used: 6 },
        { t: 'Main vendors: consultancies, facilities and data providers', src: 'Learned from 23 runs', when: '2 weeks ago', st: 'ok', used: 19 },
        { t: 'Approves invoices up to $50,000; larger ones go to Rachel', src: 'You said it', when: 'Last week', st: 'ok', used: 12 },
        { t: 'Invoices arrive in the AP inbox and against purchase orders', src: 'From your role', when: 'Setup', st: 'ok', used: 14 }
      ],
      all: [
        { t: 'Plain English in summaries, no accounting jargon', src: 'You said it', when: 'Last week', st: 'ok', used: 34, conflict: 'Formal tone with vendors' },
        { t: 'Lead with the decision, then the reasons', src: 'Learned from 6 edits', when: '2 weeks ago', st: 'ok', used: 28 },
        { t: 'Use a table for anything with more than three items', src: 'You said it', when: '3 weeks ago', st: 'ok', used: 19 },
        { t: 'Show the invoice line whenever quoting', src: 'Learned from 9 edits', when: '2 weeks ago', st: 'ok', used: 40 },
        { t: 'Never approve a payment on my behalf', src: 'You said it', when: 'Last month', st: 'ok', used: 12 }
      ],
      skill: [
        { skill: 'reply', t: 'Sign off with \u201cThanks, Sarah\u201d', src: 'Learned from 5 drafts', when: '2 weeks ago', st: 'ok', used: 11 },
        { skill: 'reply', t: 'Formal tone with vendors', src: 'You said it', when: 'Last week', st: 'ok', used: 9, conflict: 'Plain English in summaries, no accounting jargon' },
        { skill: 'nda', t: 'Show held lines first', src: 'Learned from 4 runs', when: 'Last week', st: 'ok', used: 8 },
        { skill: 'nda', t: 'Collapse checks that pass unless I open them', src: 'Learned from 6 runs', when: 'Last week', st: 'learned', used: 0 },
        { skill: 'markup', t: 'List differences by invoice number', src: 'You said it', when: '2 weeks ago', st: 'ok', used: 5 },
        { skill: 'summarize', t: 'Keep summaries under 150 words', src: 'Learned from 4 edits', when: '3 weeks ago', st: 'ok', used: 16 },
        { skill: 'email', t: 'No exclamation marks', src: 'Learned from 3 edits', when: 'Last month', st: 'ok', used: 7 }
      ],
      recent: [
        { t: 'Working on the Brightline year-end true-up', src: 'From your chats', when: '3 days ago', st: 'ok', used: 5, exp: 'Clears after 30 days' },
        { t: 'Brightline credit note expected this week', src: 'You said it', when: 'Last week', st: 'ok', used: 1, exp: 'Clears after 30 days' },
        { t: 'Priya is out until 5 January; her vendor statements come to you', src: 'You said it', when: 'Last week', st: 'ok', used: 3, exp: 'Clears after 30 days' }
      ]
    },
    mike: { work: [{ t: 'Invoices are billed to Ashby Lane Capital US LLC', src: 'You said \u201cremember this\u201d', when: 'Last week', st: 'ok' }], all: [], skill: [{ skill: 'reply', t: 'Sign off with \u201cBest, Mike\u201d', src: 'Learned from 4 edited drafts', when: 'Last week', st: 'ok' }], recent: [] },
    alex: { work: [{ t: 'Core AI PM; owns adoption for Operations, Legal and Compliance', src: 'From your role', when: 'Setup', st: 'ok' }], all: [{ t: 'Lead with the number, then the reason', src: 'You said \u201cremember this\u201d', when: '2 weeks ago', st: 'ok' }], skill: [], recent: [] }
  },
  did: { review: false, edit: false, draft: false, fork: false }, trust: { nda: { st: 'checking', n: 3 }, reply: { st: 'checking', n: 1 }, summarize: { st: 'trusted' }, markup: { st: 'new' }, clause: { st: 'new' }, email: { st: 'trusted' } }, ahead: false, started: [], dismissed: [], answered: false, dashTab: 'overview',
  signals: [], updates: { sarah: [
    { k: 'prop', id: 'p-coupa', wf: 'nda', state: 'open', t: 'Let your twin look up purchase orders in Coupa', d: 'Your invoices all need a PO. Without access, Tend asks you for it each time.', tag: 'Twin access: Coupa, read only', apply: 'coupa' },
    { k: 'prop', id: 'p-copy', wf: 'nda', state: 'open', t: 'Copy the budget owner when a line is held', d: 'You did this by hand in 4 of your last 5 vendor emails.', tag: 'Adds a preference: Vendor invoices', apply: 'copy' }
  ], mike: [], alex: [] }, helped: 0, accepted: 0,
  night: null, toast: null, menu: null, side: false, feed: { Operations: 'markup', Legal: 'summarize', Compliance: 'preclear' },
  agentDraft: null, dashSkill: 'nda', done: false
});

const vs = (n) => `v1.${n}`;
const memText = (m) => [...m.work, ...m.all, ...m.skill, ...m.recent].map((x) => x.t).join(' | ');
const label = { fine: 'Fine', amber: 'Amber', red: 'Red', esc: 'Escalate' };
let uid = 100;
const nid = () => ++uid;

function rowsFor(key, v) {
  return NDAS[key].rows.map(([id, name, st, cl, note, q]) => {
    let r = { id, name, st, cl, note, q };
    if (key === 'corvane' && id === 'rate' && v >= 4) r = { ...r, st: 'red', note: 'After-hours work needs written pre-approval under the contract, and the PO has none. Hold this $2,520 line and ask Halyard for the approval' };
    if (key === 'corvane' && id === 'bank' && v >= 5) r = { ...r, st: 'esc', note: 'New bank details: routed to Treasury to verify by phone before anything is paid' };
    return r;
  });
}

function applyV15(n) {
  const s = n.skills.find((x) => x.id === 'nda'); const corv = n.chats.find((c) => c.nda === 'corvane');
  if (s.v < 4) { s.v = 4; s.timeline.unshift({ v: 4, when: DAYS[n.day], src: 'Overnight, from Sarah\u2019s edit. Accepted by Sarah', change: 'After-hours or overtime charges are Red without written pre-approval', check: 'Checked against 21 past answers: all still right', thisWeek: true, by: 'sarah' }); }
  s.v += 1;
  s.timeline.unshift({ v: s.v, when: DAYS[n.day], src: 'Overnight, from Sarah\u2019s flag. Accepted by Sarah', change: 'Changed bank details: never pay; route to Treasury to verify first', check: 'Checked against 21 past answers: all still right', thisWeek: true, by: 'sarah' });
  s.notFor = 'Paying invoices with changed bank details (route to Treasury); payroll, taxes, or invoices already paid';
  s.body = s.body.replace(/not_for: .*/, 'not_for: ' + s.notFor).replace(/version: 1\.\d/, 'version: 1.' + s.v);
  s.accept = 84; n.helped = Math.max(n.helped, 3);
  if (corv) {
    corv.msgs.push({ id: nid(), k: 'note', text: `Re-run with Check a vendor invoice ${vs(s.v)}, after you accepted the fix.` });
    corv.msgs.push({ id: nid(), k: 'review', key: 'corvane', v: s.v, rows: rowsFor('corvane', s.v), shown: 15, accepted: false, pinned: false, rerun: true });
    corv.msgs.push({ id: nid(), k: 'esc' });
    corv.fresh = true;
  }
  return { v: s.v, corv: corv && corv.id };
}

/* ---------- app ---------- */
function App({ init }) {
  const [S, setS] = useState(init || seed());
  const ref = useRef(S); ref.current = S;
  const hot = window.claude && window.claude.hot;
  useEffect(() => { try { hot && hot.snapshot && hot.snapshot(() => ({ S: { ...ref.current, night: null, menu: null, toast: null } })); } catch (e) {} }, []);
  const up = (fn) => setS((s) => { const n = structuredClone(s); fn(n); return n; });
  const later = (ms, fn) => setTimeout(() => up(fn), ms);
  const toast = (t) => { up((n) => { n.toast = t; }); setTimeout(() => up((n) => { if (n.toast === t) n.toast = null; }), 2600); };
  const skill = (n, id) => n.skills.find((x) => x.id === id);
  const chat = (n, id) => n.chats.find((c) => c.id === id);
  const msg = (n, cid, mid) => chat(n, cid).msgs.find((m) => m.id === mid);

  useEffect(() => {
    if (!S.doc) return;
    const el = document.getElementById('cl-' + S.doc.n);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [S.doc && S.doc.n, S.doc && S.doc.key]);
  useEffect(() => {
    const close = (e) => { if (!e.target.closest('.menu,.st,.flagbtn,.attachmenu,.iconbtn,.composer')) up((n) => { n.menu = null; }); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  /* --- actions --- */
  const A = {
    toast,
    trust: (id, yes) => { up((n) => { if (yes) { n.trust[id] = { st: 'trusted' }; n.ahead = true; } else { n.trust[id].why = 'You said not yet'; n.trust[id].n = 4; } }); toast(yes ? 'Auto-run is on. New invoices are checked as they arrive.' : 'OK. Tend will ask again after a few more checks.'); },
    toggleAhead: () => { up((n) => { n.ahead = !n.ahead; }); toast(ref.current.ahead ? 'Auto-run is off.' : 'Auto-run is on. New invoices are checked as they arrive.'); },
    forkLicense: () => up((n) => {
      if (!n.skills.find((x) => x.id === 'license')) n.skills.push({ id: 'license', name: 'Check a credit note', desc: 'Check a vendor credit note: that it matches the original invoice, the amount is right, and how the money comes back. Plus the invoice checks that apply.', team: 'Operations', cleared: 'Vendor credit notes. Confidential data, not MNPI.', approval: false, v: 1, uses: 0, accept: 0, keepers: 0, pick: 0, outcome: 'Days from credit note received to applied', notFor: 'Credit notes already applied', inputs: 'the credit note, the original invoice', isNew: true, timeline: [{ v: 1, when: DAYS[n.day], src: 'Forked from Check a vendor invoice by ' + USERS[n.persona].first, change: 'Kept 9 invoice checks; added original-invoice match, amount and refund method', check: 'Not yet checked: needs 3 keepers', thisWeek: true }] });
      n.did.fork = true; if (!n.toolkit.includes('license')) n.toolkit.push('license');
    }),
    forkFromChat: (cid, mid) => { A.forkLicense(); up((n) => { msg(n, cid, mid).done = true; chat(n, cid).msgs.push({ id: nid(), k: 'forked' }); }); },
    dismiss: (t) => { up((n) => { n.dismissed.push(t); }); toast('Got it. That suggestion won\u2019t come back, and it\u2019s noted in your memory.'); },
    go: (view, extra = {}) => up((n) => { n.view = view; n.side = false; n.menu = null; Object.assign(n, extra); if (view !== 'chat') n.doc = null; }),
    persona: (p) => up((n) => { n.persona = p; n.view = !n.onboarded[p] ? 'onboard' : p === 'alex' ? 'dashboard' : 'home'; n.chatId = null; n.doc = null; n.side = false; n.toolkit = p === 'sarah' ? n.toolkit : (MINE[p] || []); }),
    finishOnboard: () => { up((n) => { n.onboarded[n.persona] = true; n.view = 'home'; n.addingTo = null; const inWf = new Set(myWorkflows(n).flatMap((w) => w.steps.map((x) => x[1]).concat(n.wfExtra[w.id] || []))); n.toolkit = Object.keys(n.ob.tk).filter((k) => n.ob.tk[k] && inWf.has(k)).concat(['email']); }); toast('Your workflows are set up. Today\u2019s work is matched to them.'); },
    addToWf: (wid, id) => { up((n) => { (n.wfExtra[wid] = n.wfExtra[wid] || []).push(id); if (!n.toolkit.includes(id)) n.toolkit.push(id); n.ob.tk[id] = true; n.addingTo = null; }); toast('Added to the workflow.'); },
    addWorkflow: (name) => { up((n) => { n.ob.added.push({ id: 'x' + n.ob.added.length, name, per: 0, perLabel: 'Added by you', ev: 'Added by you. Tend will learn its steps as you work', steps: [['Steps to work out with you', null]] }); }); toast('Workflow added. Tend will suggest skills as it sees this work.'); },
    newChat: () => up((n) => { n.view = 'chat'; n.chatId = null; n.doc = null; n.side = false; }),
    send: (text, file, skillId, wfId) => {
      const id = 'c' + nid();
      let cid = ref.current.chatId;
      up((n) => {
        if (!cid || !chat(n, cid)) {
          cid = id;
          n.chats.unshift({ id, user: n.persona, title: file ? NDAS[file].who + (file === 'license' ? ' credit note' : ' invoice') : wfId ? wfName(n, wfId) : skillId ? (n.skills.find((x) => x.id === skillId) || {}).name : (text || 'New chat').slice(0, 40), nda: file || null, skill: skillId || (file ? 'nda' : null), wf: wfId || (file && file !== 'license' ? 'nda' : null), day: n.day, msgs: [] });
          n.chatId = id;
        }
        chat(n, cid).msgs.push({ id: nid(), k: 'u', text, file, skill: skillId && !file ? skillId : null, wf: wfId || null });
        n.view = 'chat';
      });
      setTimeout(() => {
        if (file) A.review(cid, file);
        else if (wfId) A.wfStart(cid, wfId);
        else if (skillId === 'nda') later(500, (n) => chat(n, cid).msgs.push({ id: nid(), k: 'a', text: 'Attach the invoice with + and I\u2019ll check it against the contract and purchase order.' }));
        else if (skillId) A.canned(cid, skillId);
        else if (/how|what can/i.test(text)) later(500, (n) => chat(n, cid).msgs.push({ id: nid(), k: 'how' }));
        else if (/draft|reply/i.test(text)) A.reply(cid);
        else later(500, (n) => chat(n, cid).msgs.push({ id: nid(), k: 'a', text: /invoice|bill/i.test(text) ? 'This sounds like Vendor invoices. Type @ to run the workflow, or press + to attach the invoice.' : 'Tell me what you\u2019re working on, press + to attach a document, or type @ to run a workflow or use a skill.' }));
      }, 0);
    },
    review: (cid, key) => {
      const sid = nid();
      later(350, (n) => chat(n, cid).msgs.push({ id: sid, k: 'steps', items: ['Reading ' + NDAS[key].file] }));
      later(1000, (n) => { const s = skill(n, 'nda'); msg(n, cid, sid).items.push('Using ' + s.name + ' ' + vs(s.v)); });
      if (key === 'license') { later(1800, (n) => chat(n, cid).msgs.push({ id: nid(), k: 'wrongskill', done: false })); return; }
      later(1350, (n) => chat(n, cid).msgs.push({ id: nid(), k: 'inputs', key }));
      later(2100, (n) => {
        const known = /billed to/i.test(memText(n.memory[n.persona]));
        chat(n, cid).msgs.push({ id: nid(), k: 'form', key, known, entity: 'Ashby Lane Capital US LLC', purpose: NDAS[key].po, done: false });
      });
    },
    submitForm: (cid, mid) => {
      up((n) => {
        const m = msg(n, cid, mid); m.done = true;
        const mem = n.memory[n.persona];
        if (!/billed to/i.test(memText(mem))) mem.work.push({ t: 'Invoices are billed to ' + m.entity, src: 'From your answer in a chat', when: DAYS[n.day], st: 'ok' });
        const who = NDAS[m.key].who;
        if (!mem.recent.some((x) => x.t.includes(who))) mem.recent.push({ t: 'Working on the ' + who + ' invoice', src: 'From your chats', when: DAYS[n.day], st: 'ok', exp: 'Clears after 30 days' });
      });
      const m0 = msg(ref.current, cid, mid);
      const key = m0.key;
      later(300, (n) => chat(n, cid).msgs.push({ id: nid(), k: 'steps', items: ['Running 15 checks against the contract, purchase order and vendor record', 'Matching every quote against the invoice'] }));
      const rid = nid();
      later(1300, (n) => { const v = skill(n, 'nda').v; chat(n, cid).msgs.push({ id: rid, k: 'review', key, v, rows: rowsFor(key, v), shown: 0, accepted: false, pinned: false }); });
      for (let i = 1; i <= 15; i++) later(1300 + i * 90, (n) => { msg(n, cid, rid).shown = i; });
    },
    openDoc: (key, cl) => up((n) => { n.doc = { key, n: cl }; }),
    setStatus: (cid, mid, i, st) => {
      let offer = null;
      up((n) => {
        const m = msg(n, cid, mid); const r = m.rows[i];
        n.menu = null;
        if (r.st === st) return;
        r.orig = r.orig || r.st; r.st = st; r.edited = r.orig !== st; n.did.edit = true;
        n.signals.push({ type: 'edit', key: m.key, row: r.id, to: st, who: n.persona });
        const v = skill(n, 'nda').v;
        if (m.key === 'corvane' && r.id === 'rate' && st === 'red' && v < 4) offer = { rule: 'Return or destroy: when the clause has no carve-out for copies kept for legal or regulatory reasons, mark it Red and suggest the carve-out.', target: 4, specific: true };
        else if (r.edited) offer = { rule: `${r.name}: treat clauses like this one as ${label[st]}.`, target: v + 1, specific: false };
      });
    },
    flag: (cid, mid, i, reason) => {
      let dropped = false;
      up((n) => { const m = msg(n, cid, mid); m.rows[i].flag = reason; n.menu = null; n.signals.push({ type: 'flag', key: m.key, row: m.rows[i].id, reason, who: n.persona }); if (n.persona === 'sarah' && n.trust.nda.st === 'trusted' && /Missed|escalated/.test(reason)) { n.trust.nda = { st: 'checking', n: 4, why: 'Back to checking after a missed issue' }; n.ahead = false; dropped = true; } });
      if (dropped) { toast('Check a vendor invoice missed an issue, so auto-run is paused until it earns it back.'); return; }
      toast('Noted. I\u2019ll suggest what to do with it when you accept.');
    },
    applyOffer: (cid, mid) => {
      const N = skill(ref.current, 'nda').keepers;
      up((n) => { msg(n, cid, mid).state = 'checking'; });
      for (let i = 1; i <= N; i++) later(i * 70, (n) => { msg(n, cid, mid).p = i; });
      later(N * 70 + 300, (n) => {
        const m = msg(n, cid, mid); const s = skill(n, 'nda');
        s.v = s.v + 1; m.applied = s.v; m.state = 'done';
        s.timeline.unshift({ v: s.v, when: DAYS[n.day], src: USERS[n.persona].first + '\u2019s correction in chat', change: m.rule.replace(/Halyard|line \d+/gi, ''), check: `Checked against ${N} past answers: all still right`, thisWeek: true, by: n.persona });
        s.body = s.body.replace(/version: 1\.\d/, 'version: 1.' + s.v);
      });
    },
    onceOffer: (cid, mid) => { up((n) => { msg(n, cid, mid).state = 'once'; }); toast('Kept for this answer only. Tonight\u2019s run may still learn from it.'); },
    undoOffer: (cid, mid) => up((n) => {
      const m = msg(n, cid, mid); const s = skill(n, 'nda');
      const t = s.timeline.find((x) => x.v === m.applied && !x.undone); if (t) t.undone = true;
      s.v = s.v - 1; m.state = 'undone';
    }),
    accept: (cid, mid) => {
      up((n) => { const m = msg(n, cid, mid); m.accepted = true; skill(n, 'nda').keepers++; n.accepted++; n.did.review = true; if (n.persona === 'sarah' && n.trust.nda.st === 'checking') n.trust.nda.n = Math.min(5, (n.trust.nda.n || 0) + 1); });
      later(400, (n) => {
        const m = msg(n, cid, mid); const items = []; const v = skill(n, 'nda').v;
        m.rows.filter((r) => r.edited).forEach((r) => {
          if (m.key === 'corvane' && r.id === 'rate' && r.st === 'red' && v < 4) items.push({ k: 'gap', state: 'ask', t: 'You marked the after-hours line Red because the contract needs written pre-approval and the PO has none. That would apply to any vendor.', d: 'Update Check a vendor invoice: after-hours or overtime charges are Red unless the PO shows pre-approval.', rule: 'After-hours or overtime: mark it Red unless the purchase order shows written pre-approval, and suggest holding that line.' });
          else items.push({ k: 'gap', state: 'ask', t: `You changed \u201c${r.name}\u201d to ${label[r.st]}.`, d: `Update Check a vendor invoice so lines like this are ${label[r.st]}?`, rule: `${r.name}: treat lines like this one as ${label[r.st]}.` });
        });
        (NDAS[m.key].couldnt || []).forEach(() => items.push({ k: 'context', state: 'ask', t: 'The callout log wasn\u2019t attached, so the after-hours hours couldn\u2019t be checked.', d: 'Missing context, not a skill problem. I can ask for the timesheet or delivery note before checking an invoice.' }));
        m.rows.filter((r) => r.flag && !r.edited).forEach((r) => items.push({ k: 'tonight', state: 'done', t: `You flagged \u201c${r.name}\u201d as \u201c${r.flag.toLowerCase()}\u201d without saying the rule.`, d: 'Tonight\u2019s run will look at it alongside similar cases across the team and propose a fix.' }));
        if (!items.length) items.push({ k: 'keeper', state: 'done', t: 'Nothing needed changing. Saved as a keeper.', d: 'Future changes to Check a vendor invoice are checked against this one.' });
        chat(n, cid).msgs.push({ id: nid(), k: 'wrap', items2: items, next: m.key === 'larkspur' || m.key === 'corvane' ? 'Email the vendor' : null });
      });
    },
    wrapGap: (cid, mid, i) => {
      const oid = nid(); const rule = msg(ref.current, cid, mid).items2[i].rule;
      up((n) => { const it = msg(n, cid, mid).items2[i]; it.state = 'done'; it.res = 'Updated below, after checking it against answers people accepted.'; chat(n, cid).msgs.push({ id: oid, k: 'offer', rule, state: 'ask', p: 0 }); n.did.edit = true; });
      setTimeout(() => A.applyOffer(cid, oid), 50);
    },
    wrapContext: (cid, mid, i) => { up((n) => { const it = msg(n, cid, mid).items2[i]; it.state = 'done'; it.res = 'Saved to your references: ask for the timesheet or delivery note before checking.'; n.memory[n.persona].skill.push({ skill: 'nda', t: 'Ask for the timesheet or delivery note before checking', src: 'You chose it at the end of a chat', when: DAYS[n.day], st: 'ok', used: 0 }); }); toast('Saved to your references.'); },
    wrapDone: (cid, mid, i, res) => up((n) => { const it = msg(n, cid, mid).items2[i]; it.state = 'done'; it.res = res; }),
    canned: (cid, key) => {
      const sid = (CANNED[key] && CANNED[key].skill) || key;
      later(300, (n) => chat(n, cid).msgs.push({ id: nid(), k: 'steps', items: ['Using ' + (skill(n, sid) || {}).name + ' ' + vs((skill(n, sid) || {}).v || 1)] }));
      later(1100, (n) => chat(n, cid).msgs.push({ id: nid(), k: 'canned', key, skill: sid, ok: false }));
      up((n) => { if (n.trust[sid] && n.trust[sid].st === 'new') n.trust[sid] = { st: 'checking', n: 0 }; });
    },
    cannedOk: (cid, mid) => { up((n) => { msg(n, cid, mid).ok = true; const sid = msg(n, cid, mid).skill; if (n.trust[sid] && n.trust[sid].st === 'checking') n.trust[sid].n = Math.min(5, (n.trust[sid].n || 0) + 1); }); toast('Accepted. Saved as a keeper for this skill.'); },
    cannedNext: (cid, key) => { const sid = (CANNED[key] && CANNED[key].skill) || key; up((n) => { chat(n, cid).msgs.push({ id: nid(), k: 'u', text: '', skill: sid }); }); A.canned(cid, key); },
    openTask: (it) => {
      if (it.file) return A.startIntake(it);
      const id = 'c' + nid();
      up((n) => { n.started.push(it.id); n.chats.unshift({ id, user: n.persona, title: it.title.replace(/[\u201c\u201d]/g, '').slice(0, 48), nda: null, skill: it.skill, day: n.day, msgs: [{ id: nid(), k: 'u', text: it.title, skill: it.skill }] }); n.chatId = id; n.view = 'chat'; n.doc = null; });
      setTimeout(() => A.canned(id, it.canned || it.skill), 30);
    },
    pin: (cid, mid) => up((n) => { const m = msg(n, cid, mid); m.pinned = !m.pinned; }),
    reply: (cid) => {
      const short = /120 words/.test(memText(ref.current.memory[ref.current.persona]) + (ref.current.wfPrefs.nda || []).map((x) => x.t).join(' ')); up((n) => { n.did.draft = true; if (n.trust.reply.st === 'checking') n.trust.reply.n = Math.min(5, (n.trust.reply.n || 0) + 1); });
      up((n) => chat(n, cid).msgs.push({ id: nid(), k: 'steps', items: ['Using Email the vendor ' + vs(skill(n, 'reply').v) + (short ? ' with your references' : '')] }));
      later(900, (n) => { const c = chat(n, cid); chat(n, cid).msgs.push({ id: nid(), k: 'draft', short, key: c.nda || 'larkspur', who: c.nda ? NDAS[c.nda].who : 'Brightline Consulting' }); });
    },
    night: () => {
      const s0 = ref.current; const d = s0.day; const nda = skill(s0, 'nda');
      const steps = [];
      const corv = s0.chats.find((c) => c.nda === 'corvane');
      const runs = s0.chats.filter((c) => c.day === d).length;
      if (d === 0) {
        steps.push(['Read today\u2019s runs', `${runs || 1} invoice check, accepted with no corrections`]);
        steps.push(['Sorted the signals', 'Nothing to change. The accepted answer is now a keeper']);
        steps.push(['Prepared each person\u2019s update', 'Ready for the morning']);
      } else if (d === 1) {
        steps.push(['Read today\u2019s runs', '23 runs across 5 skills, 6 with corrections or flags']);
        steps.push(['Sorted the signals', '2 skill gaps, 1 preference, 1 missing context, 2 one-offs']);
        if (nda.v < 4) steps.push(['Drafted a change to Check a vendor invoice', 'After-hours charges need written pre-approval']);
        steps.push(['Drafted a change to Check a vendor invoice', 'Changed bank details go to Treasury to verify, not just a warning']);
        steps.push(['Removed names and numbers', '\u201cHalyard\u2019s new account ending 7714\u201d became \u201ca changed bank account on an invoice\u201d']);
        steps.push(nda.approval ? ['Held for approval', '\u201cChanges need approval\u201d is on for this skill'] : ['Checked against 21 past answers', 'All still right. Suggested to Sarah as ' + vs(nda.v < 4 ? 5 : nda.v + 1)]);
        steps.push(['Learned a preference for Sarah', 'Email the vendor: under 120 words, no opening pleasantry. Waiting for her OK']);
        steps.push(['Missing context, no change', 'A tip for Mike: attach the timesheet with the invoice']);
        if (corv && !nda.approval) steps.push(['Prepared a re-run of the Halyard invoice', 'It runs when Sarah accepts the fix']);
        steps.push(['Put each suggestion in Things to improve', 'Nothing changes until the person accepts']);
      } else {
        steps.push(['Read today\u2019s runs', '31 runs, 2 with corrections']);
        steps.push(['Sorted the signals', 'Both were one-offs. Nothing changed tonight']);
        steps.push(['Prepared each person\u2019s update', 'Ready for the morning']);
      }
      up((n) => { n.night = { steps, i: 0 }; n.side = false; });
      steps.forEach((_, i) => later(700 + i * 750, (n) => { if (n.night) n.night.i = i + 1; }));
    },
    endNight: () => up((n) => {
      const d = n.day; const s = skill(n, 'nda');
      n.night = null; n.day = Math.min(d + 1, 3); n.view = n.persona === 'alex' ? 'dashboard' : 'home'; n.chatId = null; n.doc = null;
      const keep = n.updates.sarah.filter((x) => x.k === 'prop' && x.state === 'open');
      if (d !== 1) {
        n.updates.sarah = keep.concat(d === 2 && n.ahead ? [{ k: 'info', t: 'Auto-run checked 2 new invoices overnight.', d: 'Both are in Ready for you. One passed every check, so it\u2019s ready to approve.' }] : d === 0 ? [{ k: 'info', t: 'Your Brightline check is now a keeper.', d: 'Future changes to Check a vendor invoice are tested against it. Nothing else needed changing.' }] : []);
        n.updates.mike = []; return;
      }
      if (s.approval) { n.updates.sarah = keep.concat([{ k: 'held', t: 'Your flag on a bank change produced a change to Check a vendor invoice. It\u2019s waiting for approval because this skill needs it.' }]); return; }
      const corv = n.chats.find((c) => c.nda === 'corvane');
      const both = s.v < 4;
      if (!both) n.helped = 3;
      n.updates.sarah = keep.concat([
        { k: 'prop', id: 'p-v15', wf: 'nda', state: 'open', t: both ? 'Two fixes for Check a vendor invoice: after-hours charges need pre-approval, and changed bank details go to Treasury' : 'Send changed bank details to Treasury, instead of marking them Amber', d: 'From your ' + (both ? 'edit and flag' : 'flag') + ' on the Halyard invoice yesterday. Checked against 21 past answers: all still right.' + (corv ? ' Accepting also re-runs the Halyard invoice.' : ''), tag: 'Updates skill: Check a vendor invoice, to ' + vs(both ? 5 : s.v + 1), apply: 'v15' },
        { k: 'prop', id: 'p-120', wf: 'nda', state: 'open', t: 'Keep vendor emails under 120 words, with no opening pleasantry', d: 'You cut the drafts down this way 3 times.', tag: 'Adds a preference: Vendor invoices', apply: 'p120' },
        { k: 'ask', t: 'Two colleagues approved travel lines under $75 without receipts this week. Should those count as fine?', d: 'Your answer goes into tonight\u2019s run.', tag: 'Question about Check a vendor invoice' }
      ]);
      n.updates.mike = [
        { k: 'changed', t: 'Check a vendor invoice improved: after-hours charges now need written pre-approval.', d: 'From a colleague\u2019s correction. Checked against 21 past answers.' },
        { k: 'tip', t: 'Attach the timesheet with the invoice.', d: 'Yesterday\u2019s check couldn\u2019t confirm the hours without it.' }
      ];
    }),
    prop: (id, yes) => {
      up((n) => {
        const x = (n.updates[n.persona] || []).find((u) => u.id === id); if (!x || x.state !== 'open') return;
        if (!yes) { x.state = 'no'; x.res = 'Not applied. Tend won\u2019t suggest it again this week.'; return; }
        x.state = 'done';
        if (x.apply === 'coupa') { n.access.coupa = true; x.res = 'Done. Your twin can look up purchase orders in Coupa, read only.'; }
        if (x.apply === 'copy') { (n.wfPrefs.nda = n.wfPrefs.nda || []).push({ t: 'Copy the budget owner when a line is held', src: 'Accepted from a suggestion', when: DAYS[n.day] }); x.res = 'Added to your Vendor invoices preferences.'; }
        if (x.apply === 'p120') { (n.wfPrefs.nda = n.wfPrefs.nda || []).push({ t: 'Vendor emails: under 120 words, no opening pleasantry', src: 'Learned from 3 edited drafts', when: DAYS[n.day] }); x.res = 'Added to your Vendor invoices preferences.'; }
        if (x.apply === 'v15') { const r = applyV15(n); x.res = 'Applied as ' + vs(r.v) + '.' + (r.corv ? ' The Halyard invoice was re-run and the bank change went to Treasury.' : ''); x.see = r.corv; x.undo = r.v; }
      });
      toast(yes ? 'Accepted.' : 'OK, not applied.');
    },
    runWorkflow: (wid) => { up((n) => { n.chatId = null; n.doc = null; n.menu = null; }); setTimeout(() => A.send('', null, null, wid), 20); },
    wfStart: (cid, wid) => {
      const w = WORKFLOWS.concat(ref.current.ob.added).find((x) => x.id === wid);
      if (wid === 'nda') return later(400, (n) => chat(n, cid).msgs.push({ id: nid(), k: 'wfstart', wid }));
      const first = w && w.steps.find((x) => x[1] && skill(ref.current, x[1]));
      if (first) return A.canned(cid, first[1]);
      later(400, (n) => chat(n, cid).msgs.push({ id: nid(), k: 'a', text: wid === 'lic' ? 'There\u2019s no credit-note skill yet. Attach the credit note with + and I\u2019ll show which invoice checks still apply, or fork Check a vendor invoice for it.' : 'This workflow has no skills yet. Tell me what you\u2019re working on and I\u2019ll suggest the steps.' }));
    },
    pickInput: (cid, key) => {
      up((n) => { const c = chat(n, cid); c.nda = key; c.skill = 'nda'; c.title = NDAS[key].who + ' invoice'; c.msgs.forEach((m) => { if (m.k === 'wfstart') m.done = key; }); c.msgs.push({ id: nid(), k: 'u', text: 'Run it on this one', file: key }); n.started.push(key === 'larkspur' ? 'in-lark' : 'in-corv'); });
      setTimeout(() => A.review(cid, key), 20);
    },
    addPref: (wid, t) => { up((n) => { (n.wfPrefs[wid] = n.wfPrefs[wid] || []).push({ t, src: 'You added it', when: DAYS[n.day] }); }); toast('Added. Every run of this workflow uses it.'); },
    delPref: (wid, i) => up((n) => { n.wfPrefs[wid].splice(i, 1); }),
    wfProp: (wid, id, yes) => { up((n) => { n.wfPropState[id] = yes ? 'done' : 'no'; if (yes && id === 'w-tre') { const w = WORKFLOWS.find((x) => x.id === 'nda'); const st = (n.wfCustom.nda || detailSteps(n, w)).slice(); const i = st.findIndex((x) => x[0] === 'Review and accept'); st.splice(i + 1, 0, ['Treasury verifies changed bank details', 'tend', null, 'Opens a ServiceNow ticket so Treasury can call the vendor on the number already on file.', { when: 'Only when bank details changed', out: 'A ticket for Treasury', gate: false }]); n.wfCustom.nda = st; } }); toast(yes ? 'Workflow updated.' : 'OK, not applied.'); },
    draftWf: (id) => up((n) => { const x = SUGG_WF.find((y) => y.id === id); n.wfDraft = { id: x.id, name: x.name, ev: x.ev, steps: x.steps, src: x.src, inputs: x.inputs }; n.view = 'newwf'; }),
    newWf: () => up((n) => { n.wfDraft = null; n.view = 'newwf'; }),
    createWf: (o) => { const id = o.sid || ('cw' + nid()); up((n) => { n.ob.added.push({ id, name: o.name, per: 2, perLabel: 'Added by you', ev: o.ev || 'Added by you', steps: o.steps.filter((x) => x[1] === 'skill' || x[1] === 'gap').map((x) => [x[0], x[2] || null]) }); n.wfCustom[id] = o.steps; n.wfSrc[id] = o.src; n.wfInputs[id] = o.inputs; if (o.sid) n.wfSugDone.push(o.sid); o.steps.forEach((x) => { if (x[2] && !n.toolkit.includes(x[2])) n.toolkit.push(x[2]); }); n.view = 'workflow'; n.wfId = id; n.wfDraft = null; }); toast('Workflow created. New work like this will show up on Home.'); },
    acceptWf: (id) => { up((n) => { const x = SUGG_WF.find((y) => y.id === id); n.wfSugDone.push(id); n.ob.added.push({ id: x.id, name: x.name, per: 2, ev: x.ev, steps: x.steps }); x.steps.forEach(([, sid]) => { if (sid && !n.toolkit.includes(sid)) n.toolkit.push(sid); }); }); toast('Workflow added. New work like this will show up on Home.'); },
    dismissWf: (id) => { up((n) => { n.wfSugDone.push(id); }); toast('OK. Tend won\u2019t suggest it again.'); },
    toggleAccess: (k) => { up((n) => { n.access[k] = !n.access[k]; }); toast(ref.current.access[k] ? 'Access turned off.' : 'Access turned on, read only.'); },
    undoSkill: (id, v) => { up((n) => { const s = skill(n, id); const t = s.timeline.find((x) => x.v === v && !x.undone); if (t) { t.undone = true; s.v = Math.max(1, s.v - 1); } }); toast('Undone. The skill is back to the previous version.'); },
    forget: (sec, i) => up((n) => { n.memory[n.persona][sec].splice(i, 1); }),
    confirmMem: (sec, i) => up((n) => { n.memory[n.persona][sec][i].st = 'ok'; }),
    confirmPref: (ok) => { up((n) => { const m = n.memory[n.persona]; const i = m.skill.findIndex((x) => x.st === 'learned' && x.skill === 'reply'); if (i >= 0) { if (ok) m.skill[i].st = 'ok'; else m.skill.splice(i, 1); } n.updates[n.persona] = n.updates[n.persona].filter((x) => !x.confirm); }); toast(ok ? 'Confirmed. Every draft will use it.' : 'Removed. It won\u2019t be used.'); },
    answer: (t) => { up((n) => { n.answered = true; n.updates[n.persona] = n.updates[n.persona].filter((x) => x.k !== 'ask'); }); toast('Thanks. \u201c' + t + '\u201d goes into tonight\u2019s run.'); },
    startIntake: (it) => {
      if (it.file) { up((n) => { n.chatId = null; n.doc = null; n.started.push(it.id); }); setTimeout(() => A.send(it.file === 'license' ? 'Can you check this credit note?' : 'Check this invoice', it.file), 30); }
      else if (it.skill) { up((n) => { n.view = 'skill'; n.skillId = it.skill; n.skillTab = 'overview'; }); }
      else { up((n) => { n.view = 'newskill'; }); }
    },
    reset: () => { setS(seed()); },
    agentEdit: (id, text) => up((n) => { n.agentDraft = { id, text, state: 'ask', p: 0 }; }),
    agentApply: () => {
      const s0 = ref.current; const sk = skill(s0, s0.agentDraft.id); const N = sk.keepers;
      up((n) => { n.agentDraft.state = 'checking'; });
      for (let i = 1; i <= N; i++) later(i * 60, (n) => { if (n.agentDraft) n.agentDraft.p = i; });
      later(N * 60 + 300, (n) => {
        const s = skill(n, n.agentDraft.id); s.v++; n.agentDraft.state = 'done';
        s.timeline.unshift({ v: s.v, when: DAYS[n.day], src: 'Agent edit by ' + USERS[n.persona].first, change: n.agentDraft.text, check: `Checked against ${N} past answers: all still right`, thisWeek: true, by: n.persona });
      });
    }
  };

  const u = USERS[S.persona];
  const myChats = S.chats.filter((c) => c.user === S.persona);
  const cur = S.chatId ? S.chats.find((c) => c.id === S.chatId) : null;

  return html`
  <div class=${'shell' + (S.doc && S.view === 'chat' ? ' doc' : '')}>
    <aside class=${'side' + (S.side ? ' open' : '')}>
      <div class="brand">${I('leaf')} Tend</div>
      <button class="newchat" onClick=${A.newChat}>${I('plus')} New chat</button>
      <button class=${'nav' + (S.view === 'home' ? ' on' : '')} onClick=${() => A.go('home')}>${I('home')} Home</button>
      <button class=${'nav' + (['skills', 'skill', 'newskill', 'workflow', 'newwf'].includes(S.view) ? ' on' : '')} onClick=${() => A.go('skills')}>${I('flow')} Workflows</button>
      <button class=${'nav' + (S.view === 'memory' ? ' on' : '')} onClick=${() => A.go('memory')}>${I('mem')} Your twin</button>
      ${S.persona === 'alex' && html`<button class=${'nav' + (S.view === 'dashboard' ? ' on' : '')} onClick=${() => A.go('dashboard')}>${I('chart')} Adoption</button>`}
      <div class="sideh">Recent chats</div>
      ${myChats.length ? myChats.map((c) => html`<button class=${'recent' + (c.id === S.chatId && S.view === 'chat' ? ' on' : '')} onClick=${() => up((n) => { n.view = 'chat'; n.chatId = c.id; n.side = false; n.doc = null; const cc = chat(n, c.id); cc.fresh = false; })}>${c.title}${c.fresh ? html`<span class="dot" title="Updated overnight"></span>` : ''}</button>`) : html`<p class="demo" style="padding:4px 10px">No chats yet</p>`}
      <div class="sidefoot">
        <div class="personas" role="group" aria-label="View as">
          ${Object.entries(USERS).map(([k, v]) => html`<button class=${'persona' + (S.persona === k ? ' on' : '')} onClick=${() => A.persona(k)} aria-pressed=${S.persona === k}><span class="av">${v.ini}</span>${v.first}</button>`)}
        </div>
        <div class="story">
          <div class="row"><span>Demo day: <b>${DAYS[S.day]}</b></span><button class="linkbtn" onClick=${A.reset}>Reset</button></div>
          ${S.day < 3 ? html`<button class="nightbtn" onClick=${A.night}>${I('moon')} Run overnight</button>` : html`<p class="demo" style="margin-top:6px">Story complete. Reset to replay.</p>`}
        </div>
      </div>
    </aside>

    <main class="main">
      <div class="top"><button class="iconbtn" aria-label="Open menu" onClick=${() => up((n) => { n.side = !n.side; })}>${I('menu')}</button><b style="font-family:var(--serif);font-size:20px">Tend</b><span class="demo" style="margin-left:auto">${u.first}, ${DAYS[S.day]}</span></div>
      ${S.view === 'onboard' && html`<${Onboard} S=${S} A=${A} up=${up} u=${u}/>`}
      ${S.view === 'home' && html`<${Home} S=${S} A=${A} up=${up} u=${u}/>`}
      ${S.view === 'chat' && html`<${Chat} S=${S} A=${A} up=${up} c=${cur}/>`}
      ${S.view === 'skills' && html`<${Skills} S=${S} A=${A} up=${up}/>`}
      ${S.view === 'skill' && html`<${SkillPage} key=${S.skillId} S=${S} A=${A} up=${up}/>`}
      ${S.view === 'workflow' && html`<${WorkflowPage} key=${S.wfId} S=${S} A=${A} up=${up}/>`}
      ${S.view === 'newwf' && html`<${NewWorkflow} key=${S.wfDraft ? S.wfDraft.id : 'blank'} S=${S} A=${A} up=${up}/>`}
      ${S.view === 'newskill' && html`<${NewSkill} S=${S} A=${A} up=${up}/>`}
      ${S.view === 'memory' && html`<${Twin} S=${S} A=${A} up=${up} u=${u}/>`}
      ${S.view === 'dashboard' && html`<${Dashboard} S=${S} A=${A} up=${up}/>`}
    </main>

    ${S.doc && S.view === 'chat' && html`<${DocPanel} S=${S} up=${up}/>`}
    ${S.night && html`<${Night} S=${S} A=${A}/>`}
    ${S.toast && html`<div class="toast" role="status">${S.toast}</div>`}
  </div>`;
}

/* ---------- composer ---------- */
const wfName = (S, id) => ((WORKFLOWS.concat(S.ob.added)).find((w) => w.id === id) || {}).name;
function Composer({ S, A, up, placeholder, down }) {
  const [t, setT] = useState('');
  const [file, setFile] = useState(null);
  const [skillId, setSkill] = useState(null);
  const [wfId, setWf] = useState(null);
  const menu = ['plus', 'attach', 'skills', 'wfs'].includes(S.menu) ? S.menu : null;
  const at = /(^|\s)@(\w*)$/.exec(t);
  const wfs = S.persona === 'sarah' ? myWorkflows(S) : WORKFLOWS.slice(0, 2);
  const tkIds = S.persona === 'sarah' ? S.toolkit : (MINE[S.persona] || []);
  const tk = tkIds.map((id) => S.skills.find((s) => s.id === id)).filter(Boolean);
  const ql = at ? at[2].toLowerCase() : '';
  const atW = at ? wfs.filter((w) => w.name.toLowerCase().includes(ql)) : [];
  const atS = at ? tk.filter((s) => s.name.toLowerCase().includes(ql)) : [];
  const clearAt = () => { if (at) setT(t.slice(0, at.index + (at[1] ? 1 : 0))); };
  const focus = () => setTimeout(() => document.getElementById('composer-input')?.focus(), 0);
  const pickSkill = (id) => { setSkill(id); setWf(null); clearAt(); up((n) => { n.menu = null; }); focus(); };
  const pickWf = (id) => { setWf(id); setSkill(null); clearAt(); up((n) => { n.menu = null; }); focus(); };
  const go = () => { if (!t.trim() && !file && !skillId && !wfId) return; A.send(t.trim() || (file ? (file === 'license' ? 'Can you check this credit note?' : 'Check this invoice') : ''), file, skillId, wfId); setT(''); setFile(null); setSkill(null); setWf(null); };
  const hint = !file && !skillId && !wfId && /\b(invoice|bill|statement)/i.test(t);
  const sname = (id) => (S.skills.find((s) => s.id === id) || {}).name;
  const showAt = at && (atW.length || atS.length);
  return html`<div class=${'composer' + (down ? ' opendown' : '')} style="position:relative">
    ${(file || skillId || wfId) && html`<div style="margin:0 4px 8px;display:flex;gap:6px;flex-wrap:wrap">
      ${wfId && html`<span class="wfchip">${I('flow')} ${wfName(S, wfId)}<button class="chipx" aria-label="Remove workflow" onClick=${() => setWf(null)}>${I('x')}</button></span>`}
      ${skillId && html`<span class="skillchip">${I('leaf')} ${sname(skillId)}<button class="chipx" aria-label="Remove skill" onClick=${() => setSkill(null)}>${I('x')}</button></span>`}
      ${file && html`<span class="filechip">${I('file')} ${NDAS[file].file}<button class="chipx" aria-label="Remove file" onClick=${() => setFile(null)}>${I('x')}</button></span>`}
    </div>`}
    <textarea id="composer-input" rows="1" placeholder=${placeholder || 'Ask anything, or type @ to run a workflow or use a skill'} value=${t} onInput=${(e) => setT(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (showAt) { atW.length ? pickWf(atW[0].id) : pickSkill(atS[0].id); } else go(); } }} aria-label="Message"></textarea>
    ${hint && html`<p class="note" style="margin:2px 6px 0">This sounds like Vendor invoices. <button class="linkbtn" onClick=${() => setWf('nda')}>Run the workflow</button>, or attach the invoice with +.</p>`}
    <div class="comprow">
      <button class="iconbtn" aria-label="Attach, run a workflow or add a skill" onClick=${() => up((n) => { n.menu = menu ? null : 'plus'; })}>${I('plus')}</button>
      <button class="iconbtn" aria-label="Run a workflow or pick a skill" onClick=${() => up((n) => { n.menu = menu === 'skills' ? null : 'skills'; })} style="font-weight:600">@</button>
      <span class="demo">Sample documents are made up</span>
      <button class="send" aria-label="Send" disabled=${!t.trim() && !file && !skillId && !wfId} onClick=${go}>${I('send')}</button>
    </div>
    ${menu === 'plus' && html`<div class="attachmenu">
      <div class="mh">Attach a file</div>
      ${['larkspur', 'corvane', 'license'].map((k) => html`<button onClick=${() => { setFile(k); up((n) => { n.menu = null; }); }}>${I('file')}<span>${NDAS[k].file}<small>${NDAS[k].kind}</small></span></button>`)}
      <div class="mh">Run a workflow</div>
      <button onClick=${() => up((n) => { n.menu = 'wfs'; })}>${I('flow')}<span>Your workflows<small>${wfs.length} workflows, every step in one go</small></span></button>
      <div class="mh">Use one skill</div>
      <button onClick=${() => up((n) => { n.menu = 'skills'; })}>${I('leaf')}<span>Your skills<small>${tk.length} skills, one step at a time</small></span></button>
    </div>`}
    ${menu === 'attach' && html`<div class="attachmenu">
      ${['larkspur', 'corvane', 'license'].map((k) => html`<button onClick=${() => { setFile(k); up((n) => { n.menu = null; }); }}>${I('file')}<span>${NDAS[k].file}<small>${NDAS[k].kind}</small></span></button>`)}
    </div>`}
    ${menu === 'wfs' && html`<div class="attachmenu">
      <div class="mh">Run a workflow</div>
      ${wfs.map((w) => html`<button onClick=${() => pickWf(w.id)}>${I('flow')}<span>${w.name}<small>${w.steps.map((x) => x[0]).join(', then ')}</small></span></button>`)}
    </div>`}
    ${(menu === 'skills' || showAt) && html`<div class="attachmenu">
      ${(showAt ? atW : wfs).length > 0 && html`<div class="mh">Workflows</div>${(showAt ? atW : wfs).map((w) => html`<button onClick=${() => pickWf(w.id)}>${I('flow')}<span>${w.name}<small>Runs every step</small></span></button>`)}`}
      ${(showAt ? atS : tk).length > 0 && html`<div class="mh">Skills</div>${(showAt ? atS : tk).map((s) => html`<button onClick=${() => pickSkill(s.id)}>${I('leaf')}<span>${s.name}<small>${s.desc}</small></span></button>`)}`}
    </div>`}
  </div>`;
}

/* ---------- workflows and onboarding ---------- */
const WORKFLOWS = [
  { id: 'nda', name: 'Vendor invoices', per: 25, ev: '25 a week, from the AP inbox and purchase orders', steps: [['Check the invoice', 'nda'], ['Email the vendor', 'reply']], cov: null },
  { id: 'stmt', name: 'Vendor statements', per: 4, ev: '4 a week, monthly statements by email', steps: [['Match it to our payments', 'markup'], ['Email the vendor', 'reply']], cov: [0, 4] },
  { id: 'payq', name: 'Payment questions from colleagues', per: 6, ev: '6 a week, in Teams chats', steps: [['Look up the payment', 'clause']], cov: [1, 6] },
  { id: 'accr', name: 'Month-end accruals', per: 0, perLabel: 'Monthly', ev: 'Once a month, from your calendar and the close checklist', steps: [['List unbilled services', 'accrual'], ['Summarize for Rachel', 'summarize']], cov: [0, 1] },
  { id: 'lic', name: 'Credit notes', per: 1, ev: '1 last month, 2 so far this month', steps: [['Check the credit note', 'license']], cov: [0, 1], isNew: true },
  { id: 'notes', name: 'Meeting notes', per: 2, ev: '2 a week, from your calendar', steps: [['Summarize meeting notes', 'notes']], cov: [2, 2] }
];
const RECOWHO = { nda: 'Used by 14 operations analysts', reply: 'Used by 11 operations analysts', clause: 'Used by 9 people in Operations', markup: 'Used by 6 operations analysts', accrual: 'Used by 5 people at month end', summarize: 'Used by 63 people', notes: 'Used by 58 people', email: 'Used by 47 people', quotes: 'Used by 8 people in Operations', license: '' };
const ADDABLE = ['summarize', 'email', 'notes', 'quotes', 'accrual', 'clause'];
const myWorkflows = (S) => WORKFLOWS.concat(S.ob.added).filter((w) => S.ob.wf[w.id] !== false);

function skillStatus(S, id) {
  if (id === 'nda' && S.ahead) return ['Auto-run on', 'auto'];
  if (!S.toolkit.includes(id) && id !== 'license') return ['Not in your toolkit yet', 'out'];
  const base = { reply: 3, summarize: 4, email: 5, notes: 2, clause: 0, markup: 0, accrual: 0, license: 0 };
  const runs = id === 'nda' ? 2 + S.chats.filter((c) => c.user === 'sarah' && c.nda && c.nda !== 'license').length
    : (base[id] || 0) + S.chats.filter((c) => c.user === 'sarah' && c.skill === id && !c.nda).length + (id === 'reply' && S.did.draft ? 1 : 0);
  if (!runs) return ['Not tried yet', 'new'];
  return [`Used ${runs} time${runs > 1 ? 's' : ''} this week`, 'used'];
}
function wfCoverage(S, w) {
  const runs = S.chats.filter((c) => c.user === 'sarah' && c.nda && c.nda !== 'license').length;
  const extra = S.chats.filter((x) => x.user === 'sarah' && x.skill === (w.steps[0] || [])[1] && !x.nda).length;
  const c0 = w.id === 'nda' ? [14 + runs, 25] : (w.cov || [0, w.per || 1]);
  return [Math.min(c0[1], c0[0] + (w.id === 'nda' ? 0 : extra)), c0[1]];
}

function WfCard({ S, A, up, w, mode }) {
  const pick = mode === 'pick';
  const sk = (id) => S.skills.find((s) => s.id === id);
  const c = wfCoverage(S, w);
  if (!pick) {
    const steps = detailSteps(S, w);
    const runs = runsFor(S, w);
    const open = runs.filter((r) => r.outcome === 'issue').length;
    const D = wfDetail(S, w);
    return html`<section class="wf">
      <div class="wfh">
        <span class="wfic">${I('flow')}</span>
        <div class="wft"><h3 class="wflink" onClick=${() => A.go('workflow', { wfId: w.id })}>${w.name}${w.isNew ? html` <span class="pill">New this month</span>` : ''}</h3>
          <span class="desc">${w.perLabel || (w.per ? 'About ' + w.per + ' a week' : '')}${D.sources.length ? ', from ' + D.sources.map((x) => (SRC[x[0]] || [0, x[0]])[1]).filter((v, i, a) => a.indexOf(v) === i).join(' and ') : ''}</span></div>
        <div class="wfmeta">
          <span class=${'health ' + (open ? 'bad' : runs.length ? 'ok' : 'none')}>${open ? `${open} problem${open > 1 ? 's' : ''} to look at` : runs.length ? 'Running well' : 'No runs yet'}</span>
          <span class="desc" style="font-size:12.5px">${c[0]} of ${c[1]} done with Tend ${w.per ? 'this week' : 'this month'}</span>
        </div>
        <button class="btn" onClick=${() => A.go('workflow', { wfId: w.id })}>Open</button><button class="btn ghost" onClick=${() => A.runWorkflow(w.id)}>Run</button>
      </div>
      <div class="wfchain">${steps.map(([st, who, id], i) => { const s = id && sk(id); const [stt, cls] = s ? skillStatus(S, id) : ['', '']; const W = WHO[who] || ['No skill yet', 'gap']; return html`
        ${i > 0 && html`<span class="wfarr">${I('arrow')}</span>`}
        <button class=${'stc ' + W[1] + (s ? ' ' + cls : '')} onClick=${() => s ? A.go('skill', { skillId: id, skillTab: 'overview' }) : A.go('workflow', { wfId: w.id })}>
          <span class=${'who ' + W[1]}>${W[0]}</span><b>${st}</b><small>${s ? s.name + '. ' + stt : who === 'you' ? 'Manual' : who === 'tend' ? 'Automatic' : 'Create or fork a skill'}</small></button>`; })}</div>
    </section>`;
  }
  const steps = w.steps.concat((S.wfExtra[w.id] || []).map((id) => ['Also uses', id]));
  const adding = S.addingTo === w.id;
  return html`<section class="wf">
    <div class="wfh">
      <span class="wfic">${I('flow')}</span>
      <div class="wft"><h3>${w.name}${w.isNew ? html` <span class="pill">New this month</span>` : ''}</h3><span class="desc">${w.ev}</span></div>
    </div>
    <div class="wfsteps">
      ${steps.map(([st, id], i) => { const s = id && sk(id); const also = st === 'Also uses'; return html`
        ${i > 0 && html`<span class="wfarr">${also ? '+' : I('arrow')}</span>`}
        <div class="wfstep"><span class="wfl">${also ? 'Also uses' : `Step ${i + 1}. ${st}`}</span>
          ${s && html`<label class=${'skc' + (S.ob.tk[id] ? ' on' : '')}><span class="skt">${I('leaf')} Skill<input type="checkbox" id=${'tk-' + w.id + '-' + i} checked=${!!S.ob.tk[id]} onChange=${() => up((n) => { n.ob.tk[id] = !n.ob.tk[id]; })} aria-label=${'Add ' + s.name}/></span><b>${s.name}</b><small>${RECOWHO[id] || s.desc}</small></label>`}
          ${!s && html`<div class="skc gap"><span class="skt">No skill yet</span><small>${id === 'license' ? 'When the first credit note arrives, Tend will offer to fork Check a vendor invoice for it.' : 'Create one, or Tend will suggest one as it sees this work.'}</small></div>`}
        </div>`; })}
      <div class="wfstep"><span class="wfl">\u00a0</span><button class=${'skc add' + (adding ? ' on' : '')} onClick=${() => up((n) => { n.addingTo = n.addingTo === w.id ? null : w.id; })}>${I('plus')}<b>Add a skill</b><small>From the library, or create one</small></button></div>
    </div>
    ${adding && html`<div class="wfadd"><span class="desc">Add to ${w.name}:</span>
      ${ADDABLE.filter((id) => !steps.some((x) => x[1] === id)).map((id) => html`<button class="chip" onClick=${() => A.addToWf(w.id, id)}>${I('leaf')} ${sk(id).name}</button>`)}
      <button class="chip" onClick=${() => A.go('newskill')}>${I('plus')} Create a new skill</button></div>`}
  </section>`;
}

function Legend() {
  return html`<div class="legend">
    <span><span class="wfic sm">${I('flow')}</span><span><b>Workflow</b><small>Work you do again and again</small></span></span>
    <span><span class="skt">${I('leaf')} Skill</span><span><b>Skill</b><small>Does one step of it for you, and improves every night</small></span></span>
    <span><span class="wfic sm add">${I('plus')}</span><span><b>Add or create</b><small>More skills for a step, or new ones for anything not covered</small></span></span>
  </div>`;
}

function Onboard({ S, A, up, u }) {
  const ob = S.ob; const step = ob.step;
  const wfs = WORKFLOWS.concat(ob.added);
  const steps = ['Connect', 'Your work', 'Skills for each step', 'How it works'];
  const [extra, setExtra] = useState('');
  const set = (fn) => up((n) => fn(n.ob));
  const scan = () => { set((o) => { o.step = 1; o.scan = 0; }); [1, 2, 3, 4].forEach((i) => setTimeout(() => up((n) => { n.ob.scan = i; if (i === 4) n.ob.step = 2; }), 650 * i)); };
  const vstep = step === 1 ? 0 : step >= 2 ? step - 1 : 0;
  return html`<div class="scrollarea"><div class=${'wrap' + (step === 3 ? ' wide' : '')}>
    <div class="obsteps">${steps.map((t, i) => html`<span class=${'obs' + (i < vstep ? ' done' : i === vstep ? ' on' : '')}><i>${i < vstep ? I('check') : i + 1}</i>${t}</span>`)}</div>

    ${step === 0 && html`<div>
      <h1 class="hello">Welcome to Tend, ${u.first}</h1>
      <p class="sub" style="max-width:60ch">Tend learns the work you do and sets up the skills that fit it. It starts by looking at your last 30 days.</p>
      <div class="list" style="margin-top:22px">${[['email', 'Email', 'Outlook and the AP inbox. Senders, subjects and attachments'], ['chats', 'Chats', 'Teams. Questions colleagues ask you'], ['docs', 'Documents', 'SharePoint. Invoices, contracts and statements you opened'], ['cal', 'Calendar', 'Recurring meetings and month-end close']].map(([k, t, d]) => html`<label class="lrow" style="cursor:pointer"><input type="checkbox" id=${'src-' + k} checked=${ob.src[k]} onChange=${() => set((o) => { o.src[k] = !o.src[k]; })}/><span class="t"><b>${t}</b><br/><small>${d}</small></span></label>`)}</div>
      <p class="desc" style="margin-top:10px">Tend reads metadata and subjects to spot recurring work. Nothing is stored as text, and only you see the results.</p>
      <div style="display:flex;gap:8px;margin-top:18px;flex-wrap:wrap"><button class="btn pri" onClick=${scan}>Look through my last 30 days</button><button class="btn" onClick=${() => set((o) => { o.step = 2; })}>Skip, I\u2019ll describe my work</button></div>
    </div>`}

    ${step === 1 && html`<div>
      <h1 class="hello">Looking through your work\u2026</h1>
      <div class="list" style="margin-top:22px">${[['286 emails', 'from 52 senders, 104 with invoices attached'], ['41 chat threads', 'in Teams'], ['118 documents', 'invoices, contracts and statements'], ['6 workflows found', 'work you do again and again']].map(([a, b], i) => html`<div class="lrow" style=${ob.scan > i ? '' : 'opacity:.35'}><span class=${'pathn' + (ob.scan > i ? ' done' : '')}>${ob.scan > i ? I('check') : ''}</span><span class="t"><b>${a}</b> <small>${b}</small></span></div>`)}</div>
    </div>`}

    ${step === 2 && html`<div>
      <h1 class="hello">Here\u2019s the work you do</h1>
      <p class="sub">Found in your last 30 days. Untick anything that isn\u2019t yours, or add what\u2019s missing.</p>
      <div class="list" style="margin-top:22px">${wfs.map((w) => html`<label class="lrow" style="cursor:pointer"><input type="checkbox" id=${'wf-' + w.id} checked=${ob.wf[w.id] !== false} onChange=${() => set((o) => { o.wf[w.id] = o.wf[w.id] === false; })}/>
        <span class="t"><b>${w.name}</b>${w.isNew ? html` <span class="pill">New this month</span>` : ''}<br/><small>${w.ev}</small></span><span class="desc">${w.perLabel || (w.per ? '~' + w.per + ' a week' : 'Added by you')}</span></label>`)}</div>
      <div class="agentedit"><input id="ob-extra" placeholder="Something missing? e.g. vendor setup and bank detail changes" value=${extra} onInput=${(e) => setExtra(e.target.value)} aria-label="Add work Tend missed"/><button class="btn" onClick=${() => { if (!extra.trim()) return; A.addWorkflow(extra.trim()); setExtra(''); }}>Add</button></div>
      <div style="margin-top:18px"><button class="btn pri" onClick=${() => set((o) => { o.step = 3; })}>That\u2019s my work</button></div>
    </div>`}

    ${step === 3 && html`<div>
      <h1 class="hello">Skills for your work</h1>
      <p class="sub" style="max-width:70ch">For each piece of your work, these are the skills that do its steps, picked from what other operations analysts use. Keep the ticked ones, add more, or create your own.</p>
      <${Legend}/>
      <div class="wflist">${myWorkflows(S).map((w) => html`<${WfCard} S=${S} A=${A} up=${up} w=${w} mode="pick"/>`)}</div>
      <div style="margin-top:18px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn pri" onClick=${() => set((o) => { o.step = 4; })}>Set up my workflows</button><span class="desc">You can change this any time in Workflows.</span></div>
    </div>`}

    ${step === 4 && html`<div>
      <h1 class="hello">How to work with it</h1>
      <p class="sub">Three habits. That\u2019s all.</p>
      <div class="cards" style="margin-top:20px">
        ${[['file', 'Start from your work', 'New invoices and questions show up on Home with the right workflow picked. In any chat, press + or type @ to run a workflow or use one skill.'], ['flag', 'Correct it in place', 'Change a status or flag a finding. When you accept, Tend suggests the fix: update the skill, or note what was missing.'], ['moon', 'Let it learn', 'Your twin learns how you like things. Each night Tend suggests improvements to your workflows; you accept or reject them on Home. Once a skill has earned it, it can run on new work automatically.']].map(([ic, t, d]) => html`<div class="scard" style="cursor:default"><span class="ic av" style="border-radius:9px">${I(ic)}</span><h3 style="font-size:18px">${t}</h3><span class="desc">${d}</span></div>`)}
      </div>
      <div style="margin-top:18px"><button class="btn pri" onClick=${A.finishOnboard}>Go to Home</button></div>
    </div>`}
  </div></div>`;
}

/* ---------- home ---------- */
const UPD_ICON = { prop: 'spark', info: 'check', fixed: 'check', changed: 'spark', learned: 'mem', tip: 'leaf', held: 'lock', ask: 'users' };
const TYPE_ICON = { nda: 'file', markup: 'file', license: 'file', followup: 'send', message: 'chat', compliance: 'shield', insight: 'chart', ready: 'check' };

function queueFor(S) {
  const p = S.persona, d = S.day, ahead = S.trust.nda.st === 'trusted' && S.ahead;
  const v = (S.skills.find((s) => s.id === 'nda') || {}).v;
  const q = [];
  const add = (o) => { if (!S.started.includes(o.id)) q.push(o); };
  if (p === 'sarah') {
    if (d === 0) add({ id: 'in-lark', g: 'needs', type: 'nda', title: 'Brightline Consulting invoice', meta: '07:42. $45,050 against PO-22817', src: ['outlook', 'AP inbox'], wf: 'nda', skill: 'nda', file: 'larkspur', act: 'Run workflow', coach: 'A first check against the contract and PO takes about a minute.' });
    if (d === 1) add({ id: 'in-corv', g: 'needs', type: 'nda', title: 'Halyard Facilities invoice', meta: '07:15. $16,589 against PO-22904', src: ['outlook', 'AP inbox'], wf: 'nda', skill: 'nda', file: 'corvane', act: 'Run workflow', coach: 'Facilities invoices often include after-hours work.' });
    if (d === 2) add({ id: 'in-lic', g: 'needs', type: 'license', title: 'Brightline credit note', meta: '08:45. A new kind of work: no skill yet', src: ['outlook', 'AP inbox'], wf: 'lic', file: 'license', act: 'Start', coach: 'People in Operations asked for a credit-note skill 6 times this week.' });
    if (d <= 2) add({ id: 'in-bw', g: 'needs', type: 'markup', title: d === 0 ? 'Northwind Data sent their November statement' : 'Northwind statement, follow-up ' + d, meta: '09:02', src: ['outlook', 'Northwind accounts'], wf: 'stmt', skill: 'markup', act: 'Match the statement', coach: 'You haven\u2019t tried Match a vendor statement. Statements took you about 40 minutes each last week.' });
    if (d === 0) add({ id: 'msg-priya', g: 'needs', type: 'message', title: 'Priya: \u201cHas Kestrel been paid for October?\u201d', meta: '08:31', src: ['teams', 'Priya Nair'], wf: 'payq', skill: 'clause', act: 'Look it up', coach: 'Look up a payment checks the payment run and the bank confirmation.' });
    if (d >= 1 && d <= 2) add({ id: 'fu-lark', g: 'needs', type: 'followup', title: 'Brightline: \u201cCould you pay this one on Net 15?\u201d', meta: 'Reply to your email, ' + (d === 1 ? '08:05' : 'yesterday'), src: ['outlook', 'Dana at Brightline'], wf: 'nda', skill: 'reply', canned: 'replyNet', act: 'Draft a response', coach: 'The contract says Net 30. You agreed early payment once this year.' });
    if (d === 2 && !ahead) add({ id: 'in-kes', g: 'needs', type: 'nda', title: 'Sable Office Supplies invoice', meta: '07:58. $2,310 against PO-22950', src: ['outlook', 'AP inbox'], wf: 'nda', skill: 'nda', canned: 'ndaSable', act: 'Run workflow' });
    if (d >= 2 && ahead) add({ id: 'rd-kes', g: 'ready', type: 'ready', title: 'Sable Office Supplies invoice', meta: 'Checked at 07:59 with Check a vendor invoice ' + vs(v), result: '14 fine, 1 Amber', src: ['tend', 'auto-run'], wf: 'nda', skill: 'nda', canned: 'ndaSable', act: 'Review the check' });
    if (d >= 3 && ahead) add({ id: 'rd-sab', g: 'ready', type: 'ready', title: 'Orion Data invoice', meta: 'Checked at 08:12. Passed every check', result: 'Ready to approve', src: ['tend', 'auto-run'], wf: 'nda', skill: 'nda', canned: 'ndaClean', act: 'Review the check' });
    if (d === 3 && v >= 5) add({ id: 'cmp-corv', g: 'needs', type: 'compliance', title: 'Treasury verified Halyard\u2019s new bank account', meta: '09:40', src: ['servicenow', 'Treasury ticket'], wf: 'nda', skill: 'reply', canned: 'replyHalyard', act: 'Email the vendor' });
    add({ id: 'w-nw', g: 'waiting', type: 'followup', title: 'Pellucid Research invoice', meta: 'You asked for a corrected invoice on Friday. No reply for ' + (3 + d) + ' days', src: ['outlook', 'sent to Ravi'], skill: 'email', act: 'Draft a nudge' });
    if (d === 2 && v >= 5) add({ id: 'w-corv', g: 'waiting', type: 'compliance', title: 'Halyard Facilities invoice', meta: 'With Treasury since this morning. Verifying the new bank details', src: ['servicenow', 'Treasury ticket'], wf: 'nda', act: 'Open chat', chat: 'corvane' });
    if (d <= 1) add({ id: 'w-orb', g: 'waiting', type: 'compliance', title: 'Orbis Print invoice', meta: 'Over $50,000, so it\u2019s with Rachel for approval', src: ['coupa', 'approvals'], act: null });
  } else if (p === 'mike') {
    add({ id: 'm-hal', g: 'needs', type: 'nda', title: d === 0 ? 'Quarry Systems invoice' : 'Halden Systems invoice', meta: '08:10', src: ['outlook', 'AP inbox'], wf: 'nda', skill: 'nda', canned: 'ndaSable', act: 'Run workflow', coach: d >= 2 ? 'Attach the timesheet: yesterday\u2019s check couldn\u2019t confirm the hours without it.' : null });
    add({ id: 'm-mk', g: 'needs', type: 'markup', title: 'Quantis sent their monthly statement', meta: '09:15', src: ['outlook', 'Quantis accounts'], wf: 'stmt', skill: 'markup', act: 'Match the statement', coach: 'Operations analysts use Match a vendor statement for monthly statements.' });
    add({ id: 'm-w', g: 'waiting', type: 'followup', title: 'Pellucid Research invoice', meta: 'Asked for a corrected invoice Tuesday. No reply yet', src: ['outlook', 'sent to Ravi'], skill: 'email', act: 'Draft a nudge' });
  } else {
    add({ id: 'a-sum', g: 'needs', type: 'insight', title: 'Summarize a document is being used for invoices', meta: '7 runs this week marked \u201cwrong skill\u201d', src: ['tend', 'adoption data'], go: 'summarize-edit', act: 'Sharpen its description' });
    add({ id: 'a-lic', g: 'needs', type: 'insight', title: 'Credit notes: 6 asks, no skill', meta: '4 people in Operations', src: ['tend', 'adoption data'], go: 'newskill', act: 'Fork a skill' });
    add({ id: 'a-mk', g: 'needs', type: 'insight', title: 'Vendor statements: 22% done with a skill in Operations', meta: 'The skill exists; few people know it', src: ['tend', 'adoption data'], go: 'picks', act: 'Feature it for Operations' });
    add({ id: 'a-stk', g: 'waiting', type: 'insight', title: '3 people tried once and didn\u2019t return', meta: 'Jordan, Ana, Ben', src: ['tend', 'adoption data'], go: 'people', act: 'See why' });
  }
  return q;
}

function Improve({ S, A, up }) {
  const ups = S.updates[S.persona] || [];
  const open = ups.filter((x) => (x.k === 'prop' && x.state === 'open') || x.k === 'ask').length;
  if (!ups.length) return html`<section class="panel"><div class="qh" style="margin:0 0 4px"><h2>Things to improve</h2></div>
    <p class="desc" style="font-size:13.5px">Tonight\u2019s run looks at the day\u2019s work across your workflows and suggests improvements here: a skill fix, a preference, an input to add. Nothing changes until you accept.</p></section>`;
  return html`<section class="panel"><div class="qh" style="margin:0 0 4px"><h2>Things to improve</h2><span class="desc">${open ? open + ' to review' : 'All reviewed'}</span></div>
    <p class="desc" style="font-size:13px;margin-bottom:4px">${S.day === 0 ? 'From setting up your workflows.' : 'From last night\u2019s run.'} Nothing changes until you accept.</p>
    ${ups.map((x) => html`<div class="ritem">
      <span class="ic">${I(UPD_ICON[x.k] || 'spark')}</span>
      <div><div>${x.t}</div>${x.d && html`<div class="desc" style="font-size:13px;margin-top:2px">${x.d}</div>`}
        ${x.tag && html`<div class="imptag">${x.tag}</div>`}
        <div class="racts">
          ${x.k === 'prop' && x.state === 'open' && html`<button class="btn pri" onClick=${() => A.prop(x.id, true)}>Accept</button><button class="btn ghost" onClick=${() => A.prop(x.id, false)}>Not now</button>`}
          ${x.k === 'prop' && x.state !== 'open' && html`<span class="desc" style="font-size:13px;color:${x.state === 'done' ? 'var(--moss)' : 'var(--muted)'}">${x.res}</span>`}
          ${x.k === 'prop' && x.state === 'done' && x.see && html`<button class="btn" onClick=${() => up((n) => { n.view = 'chat'; n.chatId = x.see; const c = n.chats.find((c) => c.id === x.see); if (c) c.fresh = false; })}>See it</button>`}
          ${x.k === 'prop' && x.state === 'done' && x.undo && html`<button class="btn ghost" onClick=${() => A.undoSkill('nda', x.undo)}>Undo</button>`}
          ${x.k === 'ask' && html`<button class="btn" onClick=${() => A.answer('Fine under $75')}>Yes, fine</button><button class="btn ghost" onClick=${() => A.answer('Keep it Amber')}>Keep it Amber</button>`}
        </div></div></div>`)}
  </section>`;
}

const PEERS = [0.8, 1.2, 1.9, 2.4, 2.8, 3.0, 3.1, 3.3, 3.9, 4.4, 5.0, 5.6, 6.8];
function Impact({ S, A, up }) {
  const p = S.persona;
  const sarah = p === 'sarah';
  const runs = S.chats.filter((c) => c.user === p && c.nda && c.nda !== 'license').length;
  const others = S.chats.filter((c) => c.user === p && c.skill && !c.nda).length;
  const hours = sarah ? +(2.9 + 0.5 * runs + 0.3 * others + 0.3 * S.day).toFixed(1) : 4.8;
  const done = sarah ? 14 + runs + others : 21, total = sarah ? 37 : 30;
  const used = sarah ? S.toolkit.filter((id) => ['used', 'auto'].includes(skillStatus(S, id)[1])).length : 4;
  const tkN = sarah ? S.toolkit.length : 4;
  const ahead = PEERS.filter((x) => x < hours).length;
  const max = 7.5;
  const days = sarah ? [1.1, 0.9, 1.4, 1.2].slice(0, S.day + 1).map((x, i) => i === S.day ? Math.max(0.4, +(hours - [1.1, 0.9, 1.4].slice(0, S.day).reduce((a, b) => a + b, 0)).toFixed(1)) : x) : [1.4, 1.1, 1.3, 1.0];
  const untried = sarah ? S.toolkit.filter((id) => skillStatus(S, id)[1] === 'new') : [];
  const nextId = untried[0];
  const nextSk = nextId && S.skills.find((s) => s.id === nextId);
  const nextTask = nextId && queueFor(S).find((x) => x.skill === nextId);
  const rows = sarah ? myWorkflows(S).filter((w) => w.per).map((w) => { const c = wfCoverage(S, w); return [w.name, c[0], c[1], w.id === 'nda' ? (0.18 * c[0]).toFixed(1) : (0.4 * c[0]).toFixed(1)]; }) : [['Vendor invoices', 15, 18, '3.1'], ['Vendor statements', 2, 4, '0.9']];
  return html`<section class="impact">
    <div class="qh"><h2>This week with AI</h2><span class="desc">${DAYS[S.day]}, sample data</span></div>
    <div class="impgrid">
      <div class="nstar">
        <span class="desc">Hours back this week</span>
        <b>${hours} h</b>
        <span class="desc">Up from ${sarah ? '2.6' : '3.9'} h last week. Time saved on work done with a workflow, measured against your own times before Tend.</span>
        <div class="daybars">${['Mon', 'Tue', 'Wed', 'Thu'].map((d, i) => html`<div><i style=${'height:' + (days[i] ? Math.min(46, Math.round(days[i] / 3 * 46) + 4) : 4) + 'px;' + (days[i] ? '' : 'opacity:.25')}></i><span>${d}</span></div>`)}</div>
      </div>
      <div class="imptiles">
        <div class="stat"><b>${done} of ${total}</b><span>Tasks done with a workflow (${Math.round(done / total * 100)}%)</span></div>
        <div class="stat"><b>${used} of ${tkN}</b><span>Skills in your workflows you used</span></div>
        <div class="stat"><b>${3 + S.day + 1} days</b><span>In a row with Tend</span></div>
        <div class="stat"><b>${sarah ? S.helped : 1}</b><span>Colleagues helped by your fixes</span></div>
      </div>
      <div class="peers">
        <span class="desc">Compared with 13 operations analysts</span>
        <div class="peerline">${PEERS.map((x) => html`<i style=${'left:' + x / max * 100 + '%'}></i>`)}<em style=${'left:' + Math.min(hours, max) / max * 100 + '%'}><span>You</span></em><u style=${'left:' + 3.1 / max * 100 + '%'}></u></div>
        <div class="peerscale"><span>0 h</span><span>Median 3.1 h</span><span>7 h</span></div>
        <p style="margin-top:8px">You\u2019re ahead of ${ahead} of 13 this week.</p>
        <table class="wftab"><tbody>${rows.map(([n, a, b, h]) => html`<tr><td>${n}</td><td><span class="track"><i style=${'width:' + a / b * 100 + '%'}></i></span></td><td class="n">${a} of ${b}</td><td class="n">${h} h</td></tr>`)}</tbody></table>
      </div>
    </div>
    ${nextSk && html`<div class="impnext"><span class="ic av" style="border-radius:8px">${I('leaf')}</span><div><b>Next: try ${nextSk.name}</b><span class="desc">${nextTask ? 'On \u201c' + nextTask.title + '\u201d. ' : ''}Analysts who use it get about 30 minutes back each time.</span></div>${nextTask ? html`<button class="btn" onClick=${() => taskAction(S, A, up, nextTask)}>Try it now</button>` : html`<button class="btn" onClick=${() => A.go('skill', { skillId: nextId, skillTab: 'overview' })}>See the skill</button>`}</div>`}
  </section>`;
}

function Home({ S, A, up, u }) {
  const p = S.persona;
  const q = queueFor(S);
  const groups = [['needs', 'Needs you'], ['ready', 'Ready for you'], ['waiting', 'Waiting on others']];
  const sk = (id) => S.skills.find((x) => x.id === id) || {};
  const needs = q.filter((x) => x.g === 'needs').length;
  const askAuto = p === 'sarah' && S.trust.nda.st === 'checking' && S.day >= 2 && S.did.review;
  const firstNeed = q.find((x) => x.g === 'needs');
  return html`<div class="scrollarea"><div class="wrap wide">
    <h1 class="hello">${S.day === 0 ? 'Good morning' : 'Morning'}, ${u.first}</h1>
    <p class="sub">${DAYS[S.day]}. ${needs ? `${needs} thing${needs > 1 ? 's' : ''} need${needs > 1 ? '' : 's'} you today` : 'Nothing needs you right now'}${q.some((x) => x.g === 'ready') ? `, ${q.filter((x) => x.g === 'ready').length} ready for review` : ''}.</p>

    <div class="homelay">
      <div class="homemain">
        <${Composer} S=${S} A=${A} up=${up} down=${true} placeholder="Ask anything, or type @ to run a workflow"/>
        ${groups.map(([g, label]) => { const items = q.filter((x) => x.g === g); if (!items.length) return null; return html`<section class="qsec">
          <div class="qh"><h2>${label}</h2><span class="desc">${items.length}</span></div>
          <div class="list">${items.map((it) => html`<div class=${'qrow' + (g === 'waiting' ? ' muted' : '')}>
            <span class="qi">${I(TYPE_ICON[it.type] || 'file')}</span>
            <div class="qbody">
              <div class="qsrc"><${SrcTag} src=${it.src}/><span class="desc">${it.meta}</span></div>
              <div class="qt">${it.title}${it.result ? html` <span class="pill" style="margin-left:4px">${it.result}</span>` : ''}</div>
              ${(it.wf || it.skill) && html`<div class="qx">
                ${it.wf && html`<span class="wfmini">${I('flow')} ${wfName(S, it.wf)}</span>`}
                ${it.skill && html`<span class="mini">${I('leaf')} ${sk(it.skill).name}${it.skill === 'nda' && S.ahead && p === 'sarah' ? ', auto-run on' : ''}</span>`}
                ${!it.skill && it.wf === 'lic' && html`<span class="mini gapmini">No skill yet</span>`}
              </div>`}
              ${it.coach && html`<div class="coach">${it.coach}</div>`}
            </div>
            ${it.act && html`<button class=${'btn' + (it === firstNeed ? ' pri' : '')} onClick=${() => taskAction(S, A, up, it)}>${it.act}</button>`}
          </div>`)}</div>
        </section>`; })}
      </div>

      <aside class="homerail">
        ${askAuto && html`<section class="panel trustask"><h2>Run Check a vendor invoice automatically?</h2>
          <p class="desc" style="margin:6px 0 10px">You accepted 5 of its checks this week and left 91% of findings as they were. Nothing was missed since v1.5.</p>
          <p class="desc" style="margin-bottom:12px">With auto-run on, new invoices are checked as they arrive and wait for you in Ready for you. You still approve every payment.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" onClick=${() => A.trust('nda', true)}>Turn on auto-run</button><button class="btn" onClick=${() => A.trust('nda', false)}>Not yet</button></div>
        </section>`}
        ${p !== 'alex' && html`<${Improve} S=${S} A=${A} up=${up}/>`}
        ${p === 'alex' && html`<section class="panel"><h2>Auto-run across Operations</h2><p class="desc" style="margin:2px 0 10px;font-size:13px">People who use a skill and have turned on auto-run</p>
          ${[['Check a vendor invoice', 9, 14], ['Email the vendor', 3, 11], ['Match a vendor statement', 1, 6]].map(([n, a, b]) => html`<div class="frow" style="grid-template-columns:minmax(0,1fr) 80px 56px;margin-bottom:8px"><span>${n}</span><span class="track"><i style=${'width:' + a / b * 100 + '%'}></i></span><span class="n">${a} of ${b}</span></div>`)}
        </section>`}
      </aside>
    </div>
    ${p !== 'alex' && html`<${Impact} S=${S} A=${A} up=${up}/>`}
    ${p !== 'alex' && html`<p class="demo" style="margin-top:14px">Sources are Outlook, Teams, Coupa and ServiceNow. Sample data: the Brightline invoice (Monday), Halyard invoice (Tuesday) and Brightline credit note (Wednesday) run end to end.</p>`}
  </div></div>`;
}

/* ---------- chat ---------- */
const CANNED = {
  markup: { skill: 'markup', title: 'Northwind Data statement, November', body: 'The statement lists 6 invoices. 4 match what we paid. Two don\u2019t:\n\u2022 ND-2231 ($4,200): we paid it on 14 November, but it shows as open. Send them the payment reference.\n\u2022 ND-2240 ($3,900): not in our system. Ask for a copy.', next: ['Email the vendor', 'reply'] },
  reply: { skill: 'reply', title: 'Draft email to Northwind Data', body: 'Hi Lena,\n\nThanks for the November statement. Two things:\n1. ND-2231 was paid on 14 November, bank reference PAY-88120.\n2. We don\u2019t have ND-2240 on file. Could you send a copy?\n\nThanks, Sarah', next: null },
  replyNet: { skill: 'reply', title: 'Draft email to Brightline', body: 'Hi Dana,\n\nOur contract with Brightline is Net 30, so BL-4471 will be paid on 31 December as usual. Happy to discuss early-payment terms at the renewal.\n\nThanks, Sarah', next: null },
  replyHalyard: { skill: 'reply', title: 'Draft email to Halyard Facilities', body: 'Hi Tom,\n\nTreasury has confirmed your new bank details, so HF-0917 will be paid on Net 30 to the new account.\n\nWe\u2019re holding the after-hours line ($2,520) until we receive the written pre-approval and the November callout log.\n\nThanks, Sarah', next: null },
  clause: { skill: 'clause', title: 'Kestrel, October invoice', body: 'Paid. Invoice KS-1022 ($7,480) went out in the 28 October payment run, and the bank confirmed it on 29 October. Bank reference PAY-87644.', next: ['Reply to Priya', 'priya'] },
  priya: { skill: 'email', title: 'Reply to Priya', body: 'Hi Priya, yes: Kestrel\u2019s October invoice (KS-1022, $7,480) was paid on 28 October. Bank reference PAY-87644.', next: null },
  email: { skill: 'email', title: 'Draft nudge to Pellucid Research', body: 'Hi Ravi,\n\nFollowing up on the corrected invoice for PE-551 that I asked for on Friday. Could you send it this week?\n\nThanks, Sarah', next: null },
  ndaSable: { skill: 'nda', title: 'Sable Office Supplies invoice', body: '14 fine, 1 Amber.\n\u2022 A $45 delivery charge isn\u2019t on the PO. Small: approve it as an exception, or ask Sable to remove it.\nThe delivery note matched, and the bank details are unchanged.', next: null },
  ndaClean: { skill: 'nda', title: 'Orion Data invoice', body: 'All 15 checks passed. $9,800 against PO-22750, same bank account, Net 30. Ready for your approval in the payment system.', next: null },
  nda: { skill: 'nda', title: 'Vendor invoice', body: '14 fine, 1 Amber.', next: null },
  accrual: { skill: 'accrual', title: 'December accruals, draft', body: '3 services received but not yet billed:\n\u2022 Brightline, December data engineering: about $41,000\n\u2022 Halyard, December cleaning: $12,000\n\u2022 Northwind Data, December feed: $4,200\nDraft entries are ready for Rachel to review.', next: null },
  notes: { skill: 'notes', title: 'Meeting notes', body: 'Decisions: renew Brightline for 12 months. Owners: Sarah drafts the renewal summary by Friday.', next: null },
  summarize: { skill: 'summarize', title: 'Summary', body: 'A short summary with the key points and open questions.', next: null }
};
const STAGES = ['Inputs', 'Check', 'Your review', 'Email the vendor', 'Done'];
function stageOf(c) {
  const f = c.msgs.find((m) => m.k === 'form'); const r = c.msgs.filter((m) => m.k === 'review').pop();
  if (c.msgs.some((m) => m.k === 'draft')) return 4;
  if (r && r.accepted) return 3;
  if (r && r.shown >= 15) return 2;
  if (r || (f && f.done)) return 1;
  return 0;
}
const SRC = { outlook: ['mail', 'Outlook'], teams: ['chat', 'Teams'], servicenow: ['shield', 'ServiceNow'], coupa: ['file', 'Coupa'], cal: ['cal', 'Calendar'], tend: ['spark', 'Tend'] };
function SrcTag({ src }) { if (!src) return null; const [k, where] = src; const [ic, app] = SRC[k] || ['file', k]; return html`<span class="srctag">${I(ic)} ${app}${where ? ', ' + where : ''}</span>`; }

function taskAction(S, A, up, it) {
  const p = S.persona;
  if (it.file) return A.startIntake(it);
  if (it.chat) { const c = S.chats.find((c) => c.nda === it.chat && c.user === p); if (c) return up((n) => { n.view = 'chat'; n.chatId = c.id; }); }
  if (it.go === 'newskill') return A.go('newskill');
  if (it.go === 'summarize-edit') return A.go('skill', { skillId: 'summarize', skillTab: 'instructions' });
  if (it.go === 'picks' || it.go === 'people') return A.go('dashboard', { dashTab: 'people' });
  if (it.skill) return A.openTask(it);
  A.toast('Not part of the sample story. The Brightline invoice, Halyard invoice and credit note run end to end.');
}

function Chat({ S, A, up, c }) {
  const endRef = useRef(null);
  const n = c ? c.msgs.length : 0;
  const last = c && c.msgs[n - 1];
  const sig = last ? (last.shown || 0) + (last.p || 0) + (last.items ? last.items.length : 0) + (last.items2 ? JSON.stringify(last.items2).length : 0) : 0;
  useEffect(() => { endRef.current && endRef.current.scrollIntoView({ block: 'end' }); }, [n, sig, c && c.id]);
  if (!c) {
    const p = S.persona; const u = USERS[p];
    const todays = queueFor(S).filter((x) => x.g !== 'waiting' && (x.file || x.skill)).slice(0, 3);
    const lark = S.chats.find((x) => x.user === p && x.nda === 'larkspur');
    const corv = S.chats.find((x) => x.user === p && x.nda === 'corvane');
    const ctx = corv && S.day >= 2 ? 'Yesterday\u2019s Halyard invoice went to Treasury.' : lark ? 'Last time you ran Vendor invoices on the Brightline invoice' + (S.did.review ? ' and accepted it.' : '.') : 'Run a workflow, use one skill, or just ask.';
    const wfs = p === 'sarah' ? myWorkflows(S) : WORKFLOWS.slice(0, 2);
    const tkIds = p === 'sarah' ? S.toolkit : (MINE[p] || []);
    return html`<div class="scrollarea"><div class="wrap" style="padding-top:7vh">
      <h1 class="hello" style="text-align:center">What\u2019s next, ${u.first}?</h1>
      <p class="sub" style="text-align:center">${ctx}</p>
      <div style="margin-top:22px"><${Composer} S=${S} A=${A} up=${up} down=${true}/></div>
      ${todays.length > 0 && html`<div class="ecsec"><h3>Pick up today\u2019s work</h3><div class="list">${todays.map((it) => html`<button class="ecrow" onClick=${() => taskAction(S, A, up, it)}>
        <span class="t"><b>${it.title}</b><span class="ecmeta"><${SrcTag} src=${it.src}/>${it.wf ? html`<span class="wfmini">${I('flow')} ${wfName(S, it.wf)}</span>` : ''}</span></span><span class="desc">${it.act}</span></button>`)}</div></div>`}
      <div class="ecsec"><h3>Run a workflow</h3><p class="desc">Every step in one go: inputs, the skills, your review, the follow-up.</p>
        <div class="rungrid">${wfs.slice(0, 4).map((w) => html`<button class="runcard" onClick=${() => A.runWorkflow(w.id)}><span class="wfic sm">${I('flow')}</span><span><b>${w.name}</b><small>${w.steps.map((x) => x[0]).join(', then ')}</small></span></button>`)}</div></div>
      <div class="ecsec"><h3>Or use one skill</h3>
        <div class="chips" style="margin-top:6px">${tkIds.slice(0, 5).map((id) => { const s = S.skills.find((x) => x.id === id); return s && html`<button class="chip" onClick=${() => A.send('', null, id)}>${I('leaf')} ${s.name}</button>`; })}
          <button class="chip" onClick=${() => A.send('How do I use you for vendor invoices?')}>${I('spark')} How do I use this?</button></div></div>
    </div></div>`;
  }
  const skillId = c.skill || (c.nda ? 'nda' : null);
  const s = skillId && S.skills.find((x) => x.id === skillId);
  const isNda = c.nda && c.nda !== 'license';
  const wf = c.wf || (isNda ? 'nda' : null);
  const st = isNda ? stageOf(c) : -1;
  return html`<div class="chathead"><h2>${c.title}</h2>
    ${wf ? (c.title !== wfName(S, wf) && html`<button class="wfchip" onClick=${() => A.go('workflow', { wfId: wf })}>${I('flow')} ${wfName(S, wf)}</button>`) : s && html`<span class="skillchip">${I('leaf')} ${s.name} ${vs(s.v)}</span>`}
    ${isNda && html`<span class="stages">${STAGES.map((t, i) => html`<span class=${'stg' + (i < st ? ' done' : i === st ? ' on' : '')}>${t}</span>`)}</span>`}</div>
  <div class="scrollarea"><div class="msgs">
    ${c.msgs.map((m) => html`<${Msg} m=${m} c=${c} S=${S} A=${A} up=${up}/>`)}
    <div ref=${endRef}></div>
  </div></div>
  <div class="composerdock"><${Composer} S=${S} A=${A} up=${up} placeholder="Reply, correct anything above, or type @ for a workflow or skill"/></div>`;
}

const WRAP_K = { gap: ['Skill gap', 'spark'], context: ['Missing context', 'file'], tonight: ['For tonight\u2019s run', 'moon'], keeper: ['Saved', 'check'] };
function Wrap({ m, c, S, A }) {
  return html`<div class="wrapcard">
    <div class="wraph"><b>What I took from this chat</b><span class="desc">${m.items2.length} thing${m.items2.length > 1 ? 's' : ''}</span></div>
    ${m.items2.map((it, i) => html`<div class="witem">
      <span class="ic">${I(WRAP_K[it.k][1])}</span>
      <div><div class="k">${WRAP_K[it.k][0]}</div><div>${it.t}</div>${it.d && html`<div class="desc" style="font-size:13px;margin-top:2px">${it.d}</div>`}
        ${it.state === 'ask' && it.k === 'gap' && html`<div class="racts"><button class="btn pri" onClick=${() => A.wrapGap(c.id, m.id, i)}>Update the skill</button><button class="btn" onClick=${() => A.wrapDone(c.id, m.id, i, 'Kept for this answer only. Tonight\u2019s run may still learn from it.')}>Just this once</button></div>`}
        ${it.state === 'ask' && it.k === 'context' && html`<div class="racts"><button class="btn pri" onClick=${() => A.wrapContext(c.id, m.id, i)}>Always ask for timesheets first</button><button class="btn" onClick=${() => A.wrapDone(c.id, m.id, i, 'Skipped.')}>Skip</button></div>`}
        ${it.state !== 'ask' && it.res && html`<div class="desc" style="font-size:13px;margin-top:4px;color:var(--moss)">${it.res}</div>`}
      </div></div>`)}
    ${m.next && html`<div class="wnext"><span class="desc">Next in Vendor invoices</span><button class="btn" onClick=${() => A.reply(c.id)}>${I('leaf')} ${m.next}</button></div>`}
  </div>`;
}

function Msg({ m, c, S, A, up }) {
  const nda = S.skills.find((x) => x.id === 'nda');
  if (m.k === 'wfstart') { const opts = ['larkspur', 'corvane'].filter((k) => !S.chats.some((x) => x.user === S.persona && x.nda === k) && (k === 'larkspur' || S.day >= 1)); return html`<div class="a"><p>Running <b>Vendor invoices</b>: gather the inputs, check the invoice, your review, then an email to the vendor if anything needs fixing. Which invoice?</p>
    ${m.done ? html`<p class="note" style="margin-top:8px">Picked ${NDAS[m.done].file}</p>` : opts.length ? html`<div class="howlist">${opts.map((k) => html`<button class="howitem" onClick=${() => A.pickInput(c.id, k)}><span class="ic av" style="border-radius:8px">${I('file')}</span><span><b>${NDAS[k].file}</b><span class="desc">${NDAS[k].who}. From the AP inbox</span></span></button>`)}</div>` : html`<p style="margin-top:8px">No new invoices in the AP inbox.</p>`}
    ${!m.done && html`<p class="note" style="margin-top:8px">Or attach another invoice with +.</p>`}</div>`; }
  if (m.k === 'inputs') { const corv = m.key === 'corvane'; const po = corv ? 'PO-22904' : 'PO-22817'; const rows = [['The invoice', 'PDF', true, NDAS[m.key].file], ['Purchase order', 'Coupa record', !!S.access.coupa, S.access.coupa ? 'Found ' + po + ' in Coupa' : 'Coupa isn\u2019t connected, so I\u2019ll ask you'], ['Timesheet or callout log', 'PDF or Excel', !corv, corv ? 'Mentioned on the invoice but not attached' : 'Approved November timesheet'], ['Vendor record', 'Vendor list', true, 'Found, bank details on file']];
    return html`<div class="inputscheck"><b>Checking the inputs</b>${rows.map(([n, fmt, ok, note]) => html`<div class=${'icrow' + (ok ? '' : ' miss')}><span class="ick">${ok ? I('check') : '!'}</span><span><b>${n}</b> <small>${fmt}</small></span><span class="desc">${note}</span></div>`)}
      ${corv ? html`<p class="note" style="margin-top:6px">The callout log is optional for this workflow, so I\u2019ll carry on and mark the hours I can\u2019t check. You can make it required in the workflow\u2019s inputs.</p>` : html`<p class="note" style="margin-top:6px">Everything required is here.</p>`}</div>`; }
  if (m.k === 'u') return html`<div class="u">${m.wf && html`<span class="wfchip">${I('flow')} ${wfName(S, m.wf)}</span>`}${m.skill && html`<span class="skillchip">${I('leaf')} ${(S.skills.find((s) => s.id === m.skill) || {}).name}</span>`}${m.file && html`<span class="filechip">${I('file')} ${NDAS[m.file].file}</span>`}${m.text && html`<span>${m.text}</span>`}</div>`;
  if (m.k === 'a') return html`<div class="a">${m.text}</div>`;
  if (m.k === 'note') return html`<p class="note">${m.text}</p>`;
  if (m.k === 'guide') return html`<p class="guide">${I('spark')} ${m.text}</p>`;
  if (m.k === 'steps') return html`<div class="steps">${m.items.map((t) => html`<div>${I('check')} ${t.startsWith('Using') ? html`<span class="skillchip">${I('leaf')} ${t.replace('Using ', '')}</span>` : t}</div>`)}</div>`;
  if (m.k === 'wrap') return html`<${Wrap} m=${m} c=${c} S=${S} A=${A}/>`;
  if (m.k === 'canned') { const k = CANNED[m.key] || CANNED[m.skill] || CANNED.summarize; return html`<div class="a">
    <div class="formcard" style="font-family:var(--serif);font-size:16px;white-space:pre-line"><b style="font-family:var(--sans);font-size:14px">${k.title}</b>\n${k.body}</div>
    <div class="racts" style="font-family:var(--sans);margin-top:10px">${m.ok ? html`<span class="pill">${I('check')} Accepted</span>` : html`<button class="btn pri" onClick=${() => A.cannedOk(c.id, m.id)}>Accept</button><button class="btn" onClick=${() => A.toast('Noted as not right. Tonight\u2019s run will look at it.')}>Not right</button>`}
      ${k.next && html`<button class="btn" onClick=${() => A.cannedNext(c.id, k.next[1])}>Next: ${k.next[0]}</button>`}</div>
    <p class="note" style="margin-top:6px">Sample answer: only the Brightline invoice, Halyard invoice and credit note run end to end.</p></div>`; }
  if (m.k === 'form') return html`<div class="a"><p>${m.done ? 'Thanks. Checking it now.' : 'Two quick questions before I check it:'}</p>
    <div class="formcard" style="margin-top:10px">
      ${!m.known ? html`<label>Which of our entities is billed?<select id=${'f-ent-' + m.id} disabled=${m.done}><option>Ashby Lane Capital US LLC</option><option>Ashby Lane Capital (UK) LLP</option></select></label>` : html`<p class="note">Billed entity from your references: Ashby Lane Capital US LLC</p>`}
      <label>${S.access.coupa ? 'Purchase order, found in Coupa' : 'Which purchase order? Coupa isn\u2019t connected'}<select id=${'f-pur-' + m.id} disabled=${m.done}><option>${m.purpose}</option><option>Another PO</option></select></label>
      <label>Vendor type<select id=${'f-type-' + m.id} disabled=${m.done}><option>${NDAS[m.key].kind}</option><option>Other</option></select></label>
      ${!m.done && html`<div><button class="btn pri" onClick=${() => A.submitForm(c.id, m.id)}>Check the invoice</button></div>`}
    </div></div>`;
  if (m.k === 'review') return html`<${Review} m=${m} c=${c} S=${S} A=${A} up=${up}/>`;
  if (m.k === 'offer') {
    const N = nda.keepers;
    return html`<div class="offer" role="region" aria-label="Update the skill">
      ${m.state === 'checking' && html`<div>Updating Check a vendor invoice. Checking against ${N} past answers people accepted\u2026 ${m.p} of ${N}</div><div class="bar"><i style=${'width:' + (m.p / N * 100) + '%'}></i></div>`}
      ${m.state === 'done' && html`<div><b>${N} still right. Applied as ${vs(m.applied)}.</b> Everyone using Check a vendor invoice gets it from now on.</div><div class="diff" style="margin-top:4px"><span class="plus">+ ${m.rule}</span></div><div class="acts"><button class="btn" onClick=${() => A.undoOffer(c.id, m.id)}>${I('undo')} Undo</button><button class="btn ghost" onClick=${() => A.go('skill', { skillId: 'nda', skillTab: 'overview' })}>See what it learned</button></div>`}
      ${m.state === 'undone' && html`<div>Undone. Check a vendor invoice is back to ${vs(nda.v)}.</div>`}
    </div>`;
  }
  if (m.k === 'wrongskill') return html`<div class="a"><p>This is a credit note, not an invoice. Check a vendor invoice isn\u2019t meant for credit notes: it would treat the $1,200 as money we owe, and it wouldn\u2019t check the original invoice or how the money comes back.</p>
    <p style="margin-top:10px">9 of its 15 checks still apply, including vendor, entity, duplicates and currency. There\u2019s no credit-note skill yet; people in Operations have asked for one 6 times this week.</p>
    ${!m.done && html`<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px"><button class="btn pri" onClick=${() => A.forkFromChat(c.id, m.id)}>Fork Check a vendor invoice into a credit-note skill</button><button class="btn" onClick=${() => A.toast('Not part of this prototype: it would run the 9 checks that apply.')}>Run the 9 checks that apply</button></div>`}</div>`;
  if (m.k === 'forked') return html`<div class="offer"><div><b>Check a credit note v1.1 is now step 1 of your Credit notes workflow.</b> It keeps the 9 invoice checks that apply and adds the original-invoice match, the amount and how the money comes back. It\u2019s marked \u201cnot yet checked\u201d until it has 3 accepted answers.</div><div class="acts"><button class="btn" onClick=${() => A.go('skill', { skillId: 'license', skillTab: 'overview' })}>Open the skill</button></div></div>`;
  if (m.k === 'esc') return html`<div class="esccard"><b>Routed to Treasury</b><span>Halyard\u2019s invoice asks us to pay a new bank account. Treasury will confirm the change by phone, using the number already on file, before anything is paid. Nothing was paid or sent; this is a handoff card.</span></div>`;
  if (m.k === 'draft') { const hal = m.key === 'corvane'; const body = hal
      ? (m.short ? 'Hi Tom,\n\nBefore we pay HF-0917:\n1. After-hours line ($2,520): please send the written pre-approval. We\u2019re holding it until then.\n2. Please send the November callout log.\n3. New bank details: our Treasury team will call you on the number we have on file to confirm.\n\nThanks, Sarah'
        : 'Hi Tom,\n\nI hope you\u2019re well, and thank you for sending over invoice HF-0917. We have been through it with the team and most of it is in order. There are, however, a few points we need to raise before we can process the payment.\n\nFirst, the after-hours line of $2,520 needs written pre-approval under our contract, so we will hold that line until we receive it. Second, could you please send the November callout log? Third, our Treasury team will be in touch to confirm your new bank details.\n\nKind regards,\nSarah')
      : (m.short ? 'Hi Dana,\n\nThanks for invoice BL-4471. Two things before we pay:\n1. Our contract terms are Net 30, so payment will go out on 31 December.\n2. Please send the receipts for the $1,850 travel line.\n\nThanks, Sarah'
        : 'Hi Dana,\n\nI hope this email finds you well, and thank you for sending over invoice BL-4471. We have reviewed it carefully and we are broadly comfortable with it. There are, however, a couple of points we would like to raise before we process the payment.\n\nFirst, our contract terms are Net 30 rather than Net 15, so payment will be made on 31 December. Second, could you please send the receipts for the travel expenses of $1,850, as our statement of work requires them?\n\nPlease let me know if you would like to discuss.\n\nKind regards,\nSarah');
    return html`<div class="a"><p class="ui" style="color:var(--muted);margin-bottom:8px">Draft email to ${m.who || 'Brightline Consulting'}${m.short ? ', using your references' : ''}. Not sent.</p>
    <div class="formcard" style="font-family:var(--serif);font-size:16px;white-space:pre-line">${body}</div>
    <p class="guide" style="margin-top:10px">${I('check')} Invoice check done for ${m.who || 'Brightline Consulting'}. Edit the draft, then send it from your email.</p></div>`; }
  if (m.k === 'how') {
    const items = [['nda', 'Mike used it on 12 invoices last week'], ['reply', 'Writes the email to the vendor from your check'], ['markup', 'For monthly vendor statements']];
    return html`<div class="a"><p>For vendor invoices, three skills fit. Each is cleared for this kind of work:</p>
      <div class="howlist">${items.map(([id, ex]) => { const s = S.skills.find((x) => x.id === id); return html`<button class="howitem" onClick=${() => A.go('skill', { skillId: id, skillTab: 'overview' })}>
        <span class="ic av" style="border-radius:8px">${I('leaf')}</span><span><b>${s.name}</b><span class="desc">${ex}</span><br/><span class="badge" style="margin-top:6px">${I('shield')} ${s.cleared}</span></span></button>`; })}</div>
      <p style="margin-top:12px">To start, press + and attach the invoice, or type @ to pick one of these.</p></div>`;
  }
  return null;
}

function Review({ m, c, S, A, up }) {
  const counts = { fine: 0, amber: 0, red: 0, esc: 0 };
  m.rows.forEach((r) => counts[r.st]++);
  const vis = m.rows.slice(0, m.shown);
  const done = m.shown >= 15;
  const couldnt = NDAS[m.key].couldnt || [];
  return html`<div class="review">
    <div class="rhead"><h3>${NDAS[m.key].who} invoice${m.rerun ? ', re-run' : ''}</h3>
      <span class="skillchip">${I('leaf')} Check a vendor invoice ${vs(m.v)}</span>
      <span class="count"><b>${counts.fine}</b> fine, <b style="color:var(--amber)">${counts.amber}</b> Amber, <b style="color:var(--red)">${counts.red}</b> Red${counts.esc ? html`, <b style="color:var(--blue)">${counts.esc}</b> escalated` : ''}</span></div>
    ${vis.map((r, i) => html`<div class="rrow">
      <div class="name">${r.name}${r.edited ? html`<span class="edited">edited</span>` : ''}</div>
      <div class="status">
        <button class=${'st ' + r.st} aria-label=${'Status ' + label[r.st] + ', change'} onClick=${() => up((n) => { n.menu = 'st-' + m.id + '-' + i; })}>${label[r.st]}</button>
        ${S.menu === 'st-' + m.id + '-' + i && html`<div class="menu"><div class="mh">Change to</div>${['fine', 'amber', 'red', 'esc'].map((st) => html`<button onClick=${() => A.setStatus(c.id, m.id, i, st)}>${label[st]}</button>`)}</div>`}
      </div>
      <div class="note">${r.note}${r.q && html`<button class="quote" onClick=${() => A.openDoc(m.key, r.cl)}><span class="cl">Line ${r.cl}</span>\u201c${r.q}\u201d</button>`}${(r.edited || r.flag) && !m.accepted && html`<span class="noted">Noted${r.flag ? ': ' + r.flag.toLowerCase() : ''}. I\u2019ll suggest what to do with it when you accept.</span>`}</div>
      <div style="position:relative"><button class=${'flagbtn' + (r.flag ? ' on' : '')} aria-label="Not right" title=${r.flag || 'Not right'} onClick=${() => up((n) => { n.menu = 'fl-' + m.id + '-' + i; })}>${I('flag')}</button>
        ${S.menu === 'fl-' + m.id + '-' + i && html`<div class="menu" style="left:auto;right:0"><div class="mh">Not right because</div>${['Missed something', 'Wrong rule', 'Wrong source', 'Should have escalated'].map((t) => html`<button onClick=${() => A.flag(c.id, m.id, i, t)}>${t}</button>`)}</div>`}
      </div>
    </div>`)}
    ${done && couldnt.length > 0 && html`<div class="couldnt"><b>Couldn\u2019t check</b>${couldnt.map((t) => html`<span>${t}</span>`)}</div>`}
    ${done && html`<div class="rfoot">
      ${m.accepted ? html`<span class="pill">${I('check')} Accepted</span>` : html`<button class="btn pri" onClick=${() => A.accept(c.id, m.id)}>Accept</button>`}
      <button class="btn" onClick=${() => A.pin(c.id, m.id)}>${m.pinned ? 'Pinned' : 'Keep this right'}</button>
      <span class="meta">${m.accepted ? 'Every quote matched the invoice.' : 'Check the Red and Amber items. Tap a status to change it, or flag a finding, then Accept.'}</span>
    </div>`}
  </div>`;
}

function DocPanel({ S, up }) {
  const d = NDAS[S.doc.key];
  return html`<aside class="docpanel" aria-label="Document">
    <div class="dochead">${I('file')} <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${d.file}</span><button class="iconbtn" aria-label="Close document" onClick=${() => up((n) => { n.doc = null; })}>${I('x')}</button></div>
    <div class="docbody"><h3>${d.title}</h3>
      ${d.clauses.map(([n, h, t]) => html`<div id=${'cl-' + n} class=${'clause' + (S.doc.n === n ? ' hl' : '')}><b>${n}. ${h}</b>${t}</div>`)}
    </div></aside>`;
}

/* ---------- skills ---------- */
const MINE = { sarah: ['nda', 'reply', 'summarize', 'email'], mike: ['nda', 'reply', 'markup', 'email'], alex: ['weekly', 'summarize', 'notes', 'email'] };
const TREND = { accrual: 'steady', nda: 'up 3', reply: 'up 2', summarize: 'down 2', cashbreak: 'up 3', preclear: 'steady', email: 'steady', markup: 'up 1', weekly: 'new', license: 'new', clause: 'up 1', notes: 'steady', policy: 'up 2', ddq: 'down 1', margin: 'steady', quotes: 'new' };
const RECO = { markup: 'Operations analysts use it for monthly statements', clause: 'Popular with operations analysts', quotes: 'Used in Operations for vendor renewals', notes: 'Used by 58 people this week' };

function SkillRow({ s, S, A, mine }) {
  const wk = s.timeline.filter((t) => t.thisWeek && !t.undone).length;
  const myRuns = s.id === 'nda' ? 2 + S.chats.filter((c) => c.user === S.persona && c.nda && c.nda !== 'license').length : 3;
  return html`<div class="srow" role="row">
    <button class="sname" onClick=${() => A.go('skill', { skillId: s.id, skillTab: 'overview' })}><b>${s.name}</b>${s.isNew ? html`<span class="pill" style="margin-left:6px">New</span>` : ''}${s.approval ? html`<span title="Changes need approval" style="color:var(--muted);margin-left:6px;display:inline-flex;width:13px;vertical-align:-1px">${I('lock')}</span>` : ''}<span class="desc">${s.desc}</span></button>
    <span class="cell"><span class="lbl">Team</span>${s.team}</span>
    <span class="cell"><span class="lbl">Cleared for</span><span class="desc">${s.cleared}</span></span>
    <span class="cell"><span class="lbl">${mine ? 'Your runs' : 'Uses'}</span>${mine ? myRuns + ' this week' : s.uses + ' this week'}</span>
    <span class="cell"><span class="lbl">Accepted</span>${s.accept ? html`${s.accept}% <small class=${/up/.test(TREND[s.id]) ? 'up' : /down/.test(TREND[s.id]) ? 'down' : 'desc'}>${TREND[s.id]}</small>` : html`<span class="desc">Not used yet</span>`}${wk ? html`<small class="learned" style="display:block">Learned ${wk} this week</small>` : ''}</span>
    <span class="cell act"><button class="btn" onClick=${() => { A.newChat(); }}>Try</button></span>
  </div>`;
}

function Skills({ S, A, up }) {
  const isS = S.persona === 'sarah';
  const [tab, setTab] = useState(isS ? 'wf' : 'mine');
  const [q, setQ] = useState('');
  const [team, setTeam] = useState('All');
  const [sort, setSort] = useState('used');
  const [newWf, setNewWf] = useState('');
  const mineIds = (isS ? S.toolkit : MINE[S.persona]).concat(S.skills.some((s) => s.id === 'license') && isS && !S.toolkit.includes('license') ? ['license'] : []);
  const match = (s) => (s.name + s.desc + s.team + s.cleared).toLowerCase().includes(q.toLowerCase()) && (team === 'All' || s.team === team);
  const sorter = (a, b) => sort === 'used' ? b.uses - a.uses : sort === 'accept' ? b.accept - a.accept : (b.timeline.filter((t) => t.thisWeek).length - a.timeline.filter((t) => t.thisWeek).length);
  const list = (tab === 'mine' ? S.skills.filter((s) => mineIds.includes(s.id)) : S.skills).filter(match).sort(sorter);
  const teams = ['All', ...Array.from(new Set(S.skills.map((s) => s.team)))];
  const hasLicense = S.skills.some((s) => s.id === 'license');
  const recs = ['markup', 'clause', 'quotes'].filter((id) => !mineIds.includes(id)).map((id) => S.skills.find((s) => s.id === id));
  const wfs = myWorkflows(S);
  const tabs = (isS ? [['wf', `My workflows (${wfs.length})`]] : [['mine', `My skills (${mineIds.length})`]]).concat([['all', `Skills library (${S.skills.length})`], ['sugg', 'Suggested skills']]);
  return html`<div class="scrollarea"><div class="wrap wide">
    <div class="pagehead"><h1>Workflows</h1><button class="btn pri" onClick=${A.newWf}>${I('plus')} Create a workflow</button></div>
    <p class="sub" style="margin:-6px 0 14px;max-width:72ch">${isS ? 'The work you do again and again. Each workflow has steps, the skills that do them, and your preferences for how it\u2019s done. Open one to see its inputs and rules, or run it.' : 'The skills you use. Tonight\u2019s overnight run improves every skill here.'}</p>
    <div class="tabs" role="tablist" style="margin-top:0">${tabs.map(([k, l]) => html`<button role="tab" aria-selected=${tab === k} class=${'tab' + (tab === k ? ' on' : '')} onClick=${() => setTab(k)}>${l}</button>`)}</div>

    ${tab === 'wf' && html`<div>
      <${SuggestedWf} S=${S} A=${A}/>
      <${Legend}/>
      <div class="wflist">${wfs.map((w) => html`<${WfCard} S=${S} A=${A} up=${up} w=${w} mode="manage"/>`)}</div>
      <section class="wf addwf"><div class="wfh"><span class="wfic add">${I('plus')}</span><div class="wft"><h3>Add a workflow</h3><span class="desc">Work Tend hasn\u2019t spotted yet. It will suggest skills for each step, or you can create one.</span></div></div>
        <div class="agentedit" style="margin-top:10px"><input id="new-wf" placeholder="e.g. Vendor setup and bank detail changes" value=${newWf} onInput=${(e) => setNewWf(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && newWf.trim()) { A.addWorkflow(newWf.trim()); setNewWf(''); } }} aria-label="New workflow"/><button class="btn" disabled=${!newWf.trim()} onClick=${() => { A.addWorkflow(newWf.trim()); setNewWf(''); }}>Add workflow</button></div>
      </section>
    </div>`}

    ${(tab === 'mine' || tab === 'all') && html`<div class="toolbar">
      <input class="search" id="skill-search" placeholder="Search by name, task or team" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Search skills"/>
      <select class="search" id="skill-team" value=${team} onChange=${(e) => setTeam(e.target.value)} aria-label="Team" style="min-width:150px">${teams.map((t) => html`<option value=${t}>${t === 'All' ? 'All teams' : t}</option>`)}</select>
      ${tab === 'all' && html`<button class="btn" onClick=${() => A.go('newskill')}>${I('plus')} Create a skill</button>`}
      <select class="search" id="skill-sort" value=${sort} onChange=${(e) => setSort(e.target.value)} aria-label="Sort" style="min-width:170px"><option value="used">Most used</option><option value="improved">Recently improved</option><option value="accept">Best accepted</option></select>
    </div>
    <div class="stable" role="table">
      <div class="srow shead" role="row"><span>Skill</span><span>Team</span><span>Cleared for</span><span>${tab === 'mine' ? 'Your runs' : 'Uses'}</span><span>Accepted</span><span></span></div>
      ${list.length ? list.map((s) => html`<${SkillRow} s=${s} S=${S} A=${A} mine=${tab === 'mine'}/>`) : html`<p class="desc" style="padding:16px">No skills match.</p>`}
    </div>`}

    ${tab === 'sugg' && html`<div class="homegrid" style="margin-top:0">
      <section class="sec"><h2>Recommended for you</h2><div class="list">
        ${recs.map((s) => html`<div class="lrow"><span class="t"><b>${s.name}</b><br/><small>${RECO[s.id]}. ${s.desc}</small></span><button class="btn" onClick=${() => A.go('skill', { skillId: s.id, skillTab: 'overview' })}>Open</button></div>`)}
      </div></section>
      <section class="sec"><h2>Asked for, with no skill yet</h2><div class="list">
        ${!hasLicense && html`<div class="lrow"><span class="t"><b>Check a credit note</b><br/><small>6 asks from 4 people in Operations this week. Forking Check a vendor invoice covers most of it</small></span><button class="btn pri" onClick=${() => A.go('newskill')}>Fork a skill</button></div>`}
        <div class="lrow"><span class="t"><b>Explain a vendor contract renewal</b><br/><small>4 asks from 2 people</small></span><button class="btn" onClick=${() => A.go('newskill')}>Describe it</button></div>
      </div></section>
    </div>`}
  </div></div>`;
}

const GOOD = {
  nda: ['Invoices from consultancies, facilities and data vendors, checked against the contract, PO, timesheet and vendor record', '\u201cCheck this invoice from Brightline\u201d with the PDF attached'],
  reply: ['Turning a checked invoice or statement into a short, specific email to the vendor', '\u201cEmail Brightline about the two Amber lines\u201d after accepting a check'],
  markup: ['Matching a vendor\u2019s monthly statement against what we paid, and listing what doesn\u2019t match', '\u201cMatch Northwind\u2019s November statement\u201d with the statement attached'],
  clause: ['Answering \u201chas this been paid?\u201d with the payment run and bank reference', '\u201cHas Kestrel been paid for October?\u201d'],
  license: ['Credit notes: original-invoice match, amount and how the money comes back, plus the invoice checks that apply', '\u201cCheck this credit note\u201d with the PDF attached']
};
const SUMMARY = (s) => s.id === 'nda'
  ? 'Checks an incoming vendor invoice in 15 steps against the contract, purchase order and vendor record, quotes the invoice line behind every finding, and says what to do about anything Amber or Red.' + (s.v >= 5 ? ' Changed bank details go to Treasury to verify first.' : '')
  : s.desc;

function SkillPage({ S, A, up }) {
  const s = S.skills.find((x) => x.id === S.skillId);
  const [body, setBody] = useState(s.body || `---\nname: ${s.id}\ndescription: ${s.desc}\ncleared_for: ${s.cleared}\n---\n# ${s.name}\n...`);
  const [ask, setAsk] = useState('');
  const tab = S.skillTab === 'learned' || S.skillTab === 'usage' ? 'overview' : S.skillTab;
  const setTab = (t) => up((n) => { n.skillTab = t; n.agentDraft = null; });
  const words = (t) => t.split(/\s+/).filter(Boolean).length;
  const seen = s.name + ' ' + s.desc + ' ' + s.cleared;
  const latest = s.timeline.find((t) => !t.undone);
  const ad = S.agentDraft && S.agentDraft.id === s.id ? S.agentDraft : null;
  const prefs = S.memory[S.persona].skill.filter((x) => x.skill === s.id);
  const tryIt = () => { A.newChat(); if (s.id === 'nda') up((n) => { n.menu = 'attach'; }); };
  return html`<div class="scrollarea"><div class="wrap wide">
    <button class="btn ghost" style="padding-left:0" onClick=${() => A.go('skills')}>All skills</button>
    <div class="pagehead" style="margin:6px 0 0"><h1>${s.name}</h1><span class="skillchip">${vs(s.v)}</span><button class="btn pri" onClick=${tryIt}>Try it</button></div>
    <p style="margin-top:8px;max-width:70ch">${SUMMARY(s)}</p>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px"><span class="badge">${I('shield')} Cleared for: ${s.cleared}</span>${s.approval ? html`<span class="badge">${I('lock')} Changes need approval</span>` : ''}${s.isNew ? html`<span class="badge">New, not yet checked</span>` : ''}</div>
    <div class="gna">
      <div><span class="k">Good at</span>${GOOD[s.id] ? GOOD[s.id][0] : s.desc}</div>
      <div><span class="k">Not for</span>${s.notFor || 'Not set yet'}</div>
      <div><span class="k">Try saying</span>${GOOD[s.id] ? GOOD[s.id][1] : '\u201cHelp me with this\u201d and attach the document'}</div>
    </div>
    <div style="margin-top:10px"><button class="btn ghost" style="padding-left:0" onClick=${() => A.toast('Link copied. Your colleague lands on this skill with Try it ready.')}>${I('users')} Share with a colleague</button></div>
    <div class="tabs" role="tablist">${[['overview', 'Overview'], ['instructions', 'Instructions'], ['examples', 'Examples']].map(([k, l]) => html`<button role="tab" aria-selected=${tab === k} class=${'tab' + (tab === k ? ' on' : '')} onClick=${() => setTab(k)}>${l}</button>`)}</div>

    ${tab === 'overview' && html`<div class="dgrid">
      <section class="panel"><h2>What it learned</h2><p class="sub">Every change, where it came from, and how it was checked</p>
        <div class="tl">${s.timeline.map((t) => html`<div class=${'tli' + (t.undone ? ' undone' : '')}>
          <span class="ver">${vs(t.v)}</span>
          <div><b>${t.change}</b><small>${t.src}, ${t.when}</small><small>${t.check}</small>${t.undone ? html`<small>Undone</small>` : ''}</div>
          ${latest === t && t.v > 1 ? html`<button class="btn" onClick=${() => A.undoSkill(s.id, t.v)}>${I('undo')} Undo</button>` : html`<span></span>`}
        </div>`)}</div>
      </section>
      <div style="display:grid;gap:20px;align-content:start">
        <section class="panel"><h2>Health</h2><p class="sub">This week, sample data</p>
          <div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr))">
            <div class="stat"><b>${s.uses}</b><span>Runs</span></div><div class="stat"><b>${s.accept}%</b><span>Accepted, ${TREND[s.id]}</span></div>
            <div class="stat"><b>${s.pick}%</b><span>Picked for the right work</span></div><div class="stat"><b>${s.id === 'nda' ? '91%' : '\u2014'}</b><span>Findings left unchanged</span></div>
          </div>
          <div style="margin-top:14px">${[['Wrong rule', 6], ['Missed something', 4], ['Should have escalated', 2], ['Wrong source', 1]].map(([k, v]) => html`<div class="frow" style="margin-bottom:6px"><span>${k}</span><span class="track"><i style=${'width:' + v / 6 * 100 + '%'}></i></span><span class="n">${v}</span></div>`)}</div>
        </section>
        <section class="panel"><h2>Your preferences for this skill</h2><p class="sub">From your workflows. Only you see these</p>
          ${prefs.length ? prefs.map((m) => html`<div class="memi" style="padding:10px 0;border:0"><div>${m.t}<small>${m.src}${m.st === 'learned' ? ', waiting for your OK' : ''}</small></div></div>`) : html`<p class="desc">None yet. When you edit its drafts the same way a few times, it learns how you like them.</p>`}
        </section>
      </div>
    </div>`}

    ${tab === 'instructions' && html`<div class="fm">
      <div class="callout"><b>What the agent sees</b><span>Always loaded when choosing a skill: the name, description and cleared-for line (${words(seen)} words). Loaded only when this skill is chosen: the instructions below (about 1,200 words).</span></div>
      ${!s.notFor && html`<div class="callout warn"><b>Hint</b><span>The description doesn\u2019t say when not to use it. A \u201cnot for\u201d line usually stops it being picked for the wrong work.</span></div>`}
      <div class="list" style="padding:0 16px">
        ${[['name', s.name, 'Always'], ['description', s.desc, 'Always'], ['cleared_for', s.cleared, 'Always'], ['not_for', s.notFor || 'Not set', 'When chosen'], ['inputs_required', s.inputs, 'When chosen'], ['outcome_metric', s.outcome, 'Dashboard only'], ['version', vs(s.v), '']].map(([k, v, w]) => html`<div class="fmrow"><span class="k"><code>${k}</code>${w && html`<br/><small>${w}</small>`}</span><span>${v}</span></div>`)}
      </div>
      <textarea class="mono" id="skill-body" value=${body} onInput=${(e) => setBody(e.target.value)} aria-label="SKILL.md"></textarea>
      <div class="agentedit"><input id="agent-edit" placeholder="Change it with the agent, e.g. also flag invoices dated more than 90 days ago" value=${ask} onInput=${(e) => setAsk(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && ask.trim()) { A.agentEdit(s.id, ask.trim()); setAsk(''); } }} aria-label="Change it with the agent"/><button class="btn pri" disabled=${!ask.trim()} onClick=${() => { A.agentEdit(s.id, ask.trim()); setAsk(''); }}>Propose</button></div>
      ${ad && html`<div class="offer">
        ${ad.state === 'ask' && html`<div><b>Proposed change</b><div class="diff" style="margin-top:8px"><span class="plus">+ ${ad.text}</span></div></div><div class="acts"><button class="btn pri" onClick=${A.agentApply}>Check and apply</button><button class="btn" onClick=${() => up((n) => { n.agentDraft = null; })}>Discard</button></div>`}
        ${ad.state === 'checking' && html`<div>Checking against ${s.keepers} past answers\u2026 ${ad.p} of ${s.keepers}</div><div class="bar"><i style=${'width:' + (ad.p / Math.max(1, s.keepers) * 100) + '%'}></i></div>`}
        ${ad.state === 'done' && html`<div><b>All still right. Applied as ${vs(s.v)}.</b></div>`}
      </div>`}
      <button class=${'switch' + (s.approval ? ' on' : '')} role="switch" aria-checked=${s.approval} onClick=${() => up((n) => { const x = n.skills.find((y) => y.id === s.id); x.approval = !x.approval; })}><i></i> Changes need approval ${s.approval ? '(automatic changes are held)' : '(off: changes apply after checks)'}</button>
    </div>`}

    ${tab === 'examples' && html`<div class="fm">
      <div class="callout"><b>${s.keepers} keepers${s.expert ? `, including ${s.expert} expert-checked` : ''}</b><span>Every accepted answer becomes a keeper. Before any change applies, the keepers are re-run and compared. Pinned ones are never dropped.</span></div>
      <div class="list">${['Brightline Consulting invoice', 'Golden invoice 07: duplicate number', 'Golden invoice 12: rate above contract', 'Northwind Data invoice', 'Golden invoice 19: changed bank account'].map((t, i) => html`<div class="lrow"><span class="t">${t}<br/><small>${i === 0 ? 'Accepted by Sarah' : i % 2 ? 'Expert-checked' : 'Accepted by Mike'}</small></span>${i === 1 ? html`<span class="pill">Pinned</span>` : ''}</div>`)}</div>
    </div>`}
  </div></div>`;
}

function NewSkill({ S, A, up }) {
  const fork = () => { A.forkLicense(); up((n) => { n.skillId = 'license'; n.skillTab = 'overview'; n.view = 'skill'; }); };
  return html`<div class="scrollarea"><div class="wrap">
    <button class="btn ghost" style="padding-left:0" onClick=${() => A.go('skills')}>All skills</button>
    <h1 class="hello" style="margin-top:6px">New skill</h1>
    <p class="sub">Start from something that already works when you can.</p>
    <div class="list" style="margin-top:22px">
      <div class="lrow"><span class="t"><b>Fork Check a vendor invoice into Check a credit note</b><br/><small>Recommended. People in Operations asked about credit notes 6 times this week. Keeps 9 of the 15 invoice checks and adds the original-invoice match, amount and refund method</small></span><button class="btn pri" onClick=${fork}>Fork it</button></div>
      <div class="lrow"><span class="t"><b>Describe a new skill</b><br/><small>Say what it should do; the agent drafts the SKILL.md and opens a test chat</small></span><button class="btn" onClick=${() => A.newChat()}>Describe</button></div>
      <div class="lrow"><span class="t"><b>Upload a SKILL.md</b><br/><small>Works with skills written for Claude</small></span><button class="btn" onClick=${() => A.toast('Upload is not part of this prototype.')}>Upload</button></div>
    </div>
  </div></div>`;
}

/* ---------- workflow pages ---------- */
const WF_DETAIL = {
  nda: {
    sources: [['outlook', 'AP inbox', 'Emails with an invoice attached'], ['coupa', 'Coupa', 'Invoices submitted against a purchase order']],
    inputs: [['The invoice', 'PDF', 'The email or Coupa', 'Required'], ['Purchase order', 'Coupa record', 'Looked up in Coupa', 'Required'], ['Timesheet or delivery note', 'PDF or Excel', 'Attached by the vendor, or Tend asks', 'For hourly work'], ['Vendor record', 'Vendor list record', 'Looked up automatically', 'Required']],
    steps: [['Gather the inputs', 'tend', null, 'Finds the PO and vendor record in Coupa, and checks nothing required is missing.'], ['Check the invoice', 'skill', 'nda', 'Runs 15 checks against the contract, PO and vendor record, quoting the invoice line behind each finding.', { out: '15 findings, each fine, Amber or Red' }], ['Review and accept', 'you', null, 'Change any finding that\u2019s wrong, or flag it. Tend learns from what you change.', { gate: true, out: 'Accepted findings' }], ['Email the vendor about any issues', 'skill', 'reply', 'Writes a short email that lists each issue with its invoice line, in your style.', { when: 'Only when something is Amber or Red', out: 'A draft email. Tend never sends it', gate: true }], ['Approve in the payment system', 'you', null, 'You approve the invoice in Coupa. Tend never approves or pays.']],
    rules: ['Never approves or pays: you approve in Coupa', 'Invoices over $50,000 go to Rachel Kim', 'Pays on the contract\u2019s terms, not the invoice\u2019s'],
    output: 'A checked invoice with every finding quoted, and a draft email when the vendor needs to fix something.',
    time: ['9 min', '24 min']
  },
  stmt: { sources: [['outlook', 'Vendor accounts teams', 'Monthly statements by email']], inputs: [['The statement', 'PDF or Excel', 'The email', 'Required'], ['Payments made', 'ERP records', 'Payment runs, read only', 'Required']], rules: ['Never changes or stops a payment'], output: 'What matches and what doesn\u2019t, and a draft email to the vendor.', time: ['12 min', '40 min'] },
  payq: { sources: [['teams', 'Teams', 'Questions that name a vendor and ask about payment']], inputs: [['Vendor and invoice or month', 'Text', 'From the question', 'Required'], ['Payment runs and bank confirmations', 'ERP records', 'Read only', 'Required']], rules: ['Answers only people who can see that vendor'], output: 'A one-line answer with the bank reference.', time: ['2 min', '15 min'] },
  accr: { sources: [['cal', 'Month-end close', 'Close checklist, last 3 working days']], inputs: [['Open purchase orders', 'Coupa records', 'Coupa', 'Required'], ['Goods and services received', 'Coupa receipts', 'Coupa', 'Required']], rules: ['Drafts entries only. Never posts to the ledger'], output: 'Draft accrual entries and a summary for Rachel.', time: ['1 h', '3 h'] },
  lic: { sources: [['outlook', 'AP inbox', 'Emails with a credit note attached']], inputs: [['The credit note', 'PDF', 'The email', 'Required'], ['The original invoice', 'Coupa record', 'Looked up in Coupa', 'Required']], rules: ['Never applies a credit: you do it in Coupa'], output: 'A checked credit note.', time: ['\u2014', '20 min'] },
  notes: { sources: [['cal', 'Calendar', 'Recurring meetings']], inputs: [['Notes or transcript', 'Text', 'From the meeting', 'Required']], rules: [], output: 'Decisions, owners and next steps.', time: ['3 min', '15 min'] }
};
const PAST_RUNS = {
  nda: [
    { t: 'Northwind Data invoice', when: 'Last Fri 10:12', inputs: [4, 4], result: '14 fine, 1 Amber', outcome: 'good', why: 'Accepted with no changes.', dur: '3 min', steps: ['Inputs: all 4 found', 'Checked: 14 fine, 1 Amber', 'You accepted with no changes', 'No email needed'] },
    { t: 'Kestrel invoice', when: 'Last Thu 15:40', inputs: [4, 4], result: '13 fine, 2 Amber', outcome: 'fixed', cat: 'Wrong rule', why: 'You changed payment terms from Amber to fine: Kestrel\u2019s contract is Net 15. The skill learned it in v1.3.', dur: '7 min', steps: ['Inputs: all 4 found', 'Checked: 13 fine, 2 Amber', 'You changed 1 finding', 'Email drafted and sent by you'] },
    { t: 'Pellucid Research invoice', when: 'Last Wed 14:30', inputs: [3, 4, 'The PO number on the invoice doesn\u2019t exist'], result: 'Sent back to the vendor', outcome: 'fixed', cat: 'Input problem', why: 'The invoice quoted a PO that doesn\u2019t exist, so Tend stopped and asked you. You asked Pellucid for a corrected invoice.', dur: '9 min', steps: ['Inputs: PO not found, run paused', 'You asked the vendor', 'Waiting on a corrected invoice'] },
    { t: 'Orion Data invoice', when: 'Last Tue 11:05', inputs: [4, 4], result: '15 fine', outcome: 'good', why: 'Accepted with no changes.', dur: '2 min', steps: ['Inputs: all 4 found', 'Checked: 15 fine', 'You accepted', 'No email needed'] },
    { t: 'Sable Office Supplies invoice', when: 'Last Mon 09:20', inputs: [4, 4], result: '14 fine, 1 Amber', outcome: 'good', why: 'Accepted with no changes.', dur: '3 min', steps: ['Inputs: all 4 found', 'Checked: 14 fine, 1 Amber', 'You accepted', 'No email needed'] }
  ],
  stmt: [{ t: 'Quantis statement, October', when: 'Last month', inputs: [2, 2], result: '1 difference', outcome: 'good', why: 'Accepted.', dur: '12 min', steps: ['Inputs: both found', 'Matched 8 invoices, 1 difference', 'You accepted', 'Email drafted'] }],
  payq: [{ t: 'Orion Data, November', when: 'Last week', inputs: [2, 2], result: 'Paid on 14 Nov', outcome: 'good', why: 'Accepted.', dur: '1 min', steps: ['Found the payment run', 'Answered in the Teams thread'] }],
  accr: [{ t: 'November accruals', when: 'Last month', inputs: [2, 2], result: '4 entries', outcome: 'fixed', cat: 'Missing context', why: 'One receipt was logged late, so you added an entry by hand.', dur: '55 min', steps: ['Inputs: both found', 'Drafted 4 entries', 'You added 1 by hand', 'Summary sent to Rachel'] }]
};
const SUGG_WF = [
  { id: 'vsetup', name: 'Vendor setup and bank changes', from: 0, ev: 'Seen 3 times this month in your email: new-vendor forms, W-9s and bank letters', steps: [['Gather the vendor documents', 'tend', null, 'New-vendor form, W-9 and bank letter'], ['Check the vendor documents', 'gap', null, 'No skill yet: create one, or fork Check a vendor invoice'], ['Treasury verifies the bank details', 'tend', null, 'Tend opens a ServiceNow ticket'], ['Ask the vendor for what\u2019s missing', 'skill', 'reply', 'Drafts only'], ['Add the vendor in Coupa', 'you', null, 'Outside Tend']], src: { outlook: true, servicenow: true }, inputs: [['New-vendor form', 'PDF', 'The email', 'Required'], ['W-9', 'PDF', 'The email', 'Required'], ['Bank letter', 'PDF on letterhead', 'The email', 'Required']] },
  { id: 'trueup', name: 'Year-end vendor true-ups', from: 2, ev: '2 threads this week with Brightline and Halyard about year-end balances', steps: [['Gather the statements', 'tend', null, ''], ['Match them to our payments', 'skill', 'markup', ''], ['Summarize for Rachel', 'skill', 'summarize', ''], ['Agree the balance with the vendor', 'you', null, '']], src: { outlook: true }, inputs: [['Vendor statement', 'PDF or Excel', 'The email', 'Required'], ['Payments this year', 'ERP records', 'Read only', 'Required']] }
];
const WHO = { tend: ['Tend', 'tend'], skill: ['Skill', 'skill'], you: ['You', 'you'], gap: ['No skill yet', 'gap'] };
const WFPROPS = {
  nda: [
    { id: 'w-ts', from: 2, t: 'Make the timesheet required for hourly invoices', d: '1 of the last 7 runs couldn\u2019t check the hours because it was missing. Tend will ask for it before running.', tag: 'Changes the inputs' },
    { id: 'w-tre', from: 2, t: 'Add a step: Treasury verifies changed bank details', d: 'So a bank change never waits on your review. Tend opens the ServiceNow ticket right after the check.', tag: 'Adds a step' }
  ],
  stmt: [{ id: 'w-stmt', from: 0, t: 'Start the match as soon as a statement arrives', d: 'Statements wait a day on average before you open them.', tag: 'Runs it automatically' }]
};

function wfDetail(S, w) {
  const base = WF_DETAIL[w.id];
  if (base) return base;
  const src = S.wfSrc[w.id] || { tend: true };
  return { sources: Object.keys(src).filter((k) => src[k]).map((k) => [k, '', 'Work like this arrives here']), inputs: S.wfInputs[w.id] || [], rules: [], output: 'Tend will learn this as you work.', time: ['\u2014', '\u2014'] };
}
function detailSteps(S, w) {
  if (S.wfCustom[w.id]) return S.wfCustom[w.id];
  if (w.id === 'nda') return WF_DETAIL.nda.steps.concat((S.wfExtra.nda || []).map((id) => ['Also uses ' + (S.skills.find((s) => s.id === id) || {}).name, 'skill', id, '']));
  return [['Gather the inputs', 'tend', null, 'Collects what the steps need']]
    .concat(w.steps.map(([st, id]) => [st, id ? 'skill' : 'gap', id, '']))
    .concat((S.wfExtra[w.id] || []).map((id) => ['Also uses ' + (S.skills.find((s) => s.id === id) || {}).name, 'skill', id, '']))
    .concat([['Review and finish', 'you', null, 'You check the result before anything goes out']]);
}
function runsFor(S, w) {
  const v = (S.skills.find((s) => s.id === 'nda') || {}).v;
  const out = [];
  if (w.id === 'nda') {
    if (S.ahead && S.day >= 3) out.push({ t: 'Sable Office Supplies invoice', when: 'Thu 07:59', inputs: [4, 4], result: '14 fine, 1 Amber', outcome: 'good', why: 'Ran automatically. Waiting for your review.', dur: '1 min', auto: true, steps: ['Started by auto-run', 'Inputs: all 4 found', 'Checked: 14 fine, 1 Amber', 'Waiting for you'] });
    const corv = S.chats.find((c) => c.user === 'sarah' && c.nda === 'corvane');
    const lark = S.chats.find((c) => c.user === 'sarah' && c.nda === 'larkspur');
    if (corv) {
      const r = corv.msgs.find((m) => m.k === 'review');
      out.push({ t: 'Halyard Facilities invoice', when: 'Tue 07:16', chat: corv.id, inputs: [3, 4, 'The callout log wasn\u2019t attached'], result: v >= 5 ? 'Re-run: after-hours Red, bank change to Treasury' : r && r.accepted ? 'After your edits: 1 Red, 2 Amber' : 'In progress', outcome: v >= 5 ? 'fixed' : 'issue', cat: 'Skill gap and a missing input', why: 'After-hours work had no pre-approval: you fixed the skill (v1.4). A bank change was only marked Amber: ' + (v >= 5 ? 'fixed in v1.5 and sent to Treasury.' : 'the fix is waiting for you in Things to improve.') + ' The callout log was missing, so the hours weren\u2019t checked.', dur: '11 min', steps: ['Inputs: 3 of 4, callout log missing', 'Checked: 13 fine, 2 Amber', 'You changed 1 finding and flagged 1', v >= 5 ? 'Re-run sent the bank change to Treasury' : 'Email not drafted yet'] });
    }
    if (lark) {
      const r = lark.msgs.find((m) => m.k === 'review'); const ed = r && r.rows.some((x) => x.edited);
      out.push({ t: 'Brightline Consulting invoice', when: 'Mon 07:44', chat: lark.id, inputs: S.access.coupa ? [4, 4] : [4, 4, 'You gave the PO: Coupa wasn\u2019t connected'], result: '13 fine, 2 Amber', outcome: ed ? 'fixed' : r && r.accepted ? 'good' : 'issue', cat: ed ? 'You changed findings' : '', why: r && r.accepted ? (ed ? 'You changed findings before accepting.' : 'Accepted with no changes. Email drafted.') : 'Not finished yet.', dur: '4 min', steps: ['Inputs: all 4 found', 'Checked: 13 fine, 2 Amber', r && r.accepted ? 'You accepted' : 'Waiting for your review', lark.msgs.some((m) => m.k === 'draft') ? 'Email drafted' : 'No email yet'] });
    }
  } else {
    S.chats.filter((c) => c.user === 'sarah' && c.skill === (w.steps[0] || [])[1] && !c.nda).forEach((c) => out.push({ t: c.title, when: DAYS[c.day] || 'Earlier', chat: c.id, inputs: [1, 1], result: c.msgs.some((m) => m.ok) ? 'Accepted' : 'Draft ready', outcome: 'good', why: c.msgs.some((m) => m.ok) ? 'Accepted.' : 'Waiting for your review.', dur: '2 min', steps: ['Ran ' + (S.skills.find((s) => s.id === c.skill) || {}).name] }));
  }
  return out.concat(PAST_RUNS[w.id] || []);
}

const STEP_ICON = { tend: 'spark', skill: 'leaf', you: 'users', gap: 'plus' };
const isGather = (st) => st[1] === 'tend' && /^Gather/i.test(st[0]);

function StepForm({ S, A, init, max, onSave, onCancel, fixed }) {
  const o = init ? (init[4] || {}) : {};
  const [name, setName] = useState(init ? init[0] : '');
  const [desc, setDesc] = useState(init ? init[3] || '' : '');
  const [who, setWho] = useState(init ? (init[1] === 'gap' ? 'skill' : init[1]) : 'you');
  const [sid, setSid] = useState(init && init[2] ? init[2] : 'summarize');
  const [when, setWhen] = useState(o.when || '');
  const [out, setOut] = useState(o.out || '');
  const [gate, setGate] = useState(o.gate != null ? o.gate : (init ? init[1] === 'you' : true));
  const [pos, setPos] = useState(String(init ? -1 : max));
  const save = () => { if (!name.trim()) return; onSave([name.trim(), who, who === 'skill' ? sid : null, desc.trim(), { when: when.trim(), out: out.trim(), gate: who === 'you' ? true : gate }], +pos); };
  return html`<div class="stepform">
    <b>${init ? 'Edit step' : 'Add a step'}</b>
    <label>Step name<input id="sf-name" class="search" value=${name} onInput=${(e) => setName(e.target.value)} placeholder="e.g. Check the W-9 is signed"/></label>
    <label>What happens in this step<textarea id="sf-desc" class="search" rows="2" value=${desc} onInput=${(e) => setDesc(e.target.value)} placeholder="e.g. Compare the signature and date on the W-9 with the new-vendor form. Flag anything older than a year."></textarea></label>
    <div class="sfwho" role="radiogroup" aria-label="Who does it">
      ${[['you', 'users', 'You', 'You do it by hand'], ['skill', 'leaf', 'Tend, with a skill', 'A skill does it the same way every time'], ['tend', 'spark', 'Tend, automatically', 'Looks something up, routes or files it']].map(([k, ic, t, d]) => html`<button role="radio" aria-checked=${who === k} class=${'sfopt' + (who === k ? ' on' : '')} onClick=${() => setWho(k)}><span class=${'fnode sm ' + k}>${I(ic)}</span><span><b>${t}</b><small>${d}</small></span></button>`)}
    </div>
    ${who === 'skill' && html`<div class="asrow"><label>Which skill<select id="sf-skill" class="search" value=${sid} onChange=${(e) => setSid(e.target.value)}>${S.skills.map((s) => html`<option value=${s.id}>${s.name}</option>`)}</select></label><button class="btn ghost" onClick=${() => A.go('newskill')}>${I('plus')} Create a new skill</button></div>`}
    <div class="asrow">
      <label style="flex:1">Only when (optional)<input id="sf-when" class="search" value=${when} onInput=${(e) => setWhen(e.target.value)} placeholder="e.g. Only when the amount is over $50,000"/></label>
      <label style="flex:1">What it produces (optional)<input id="sf-out" class="search" value=${out} onInput=${(e) => setOut(e.target.value)} placeholder="e.g. A list of missing documents"/></label>
    </div>
    ${who !== 'you' && html`<label class="sfcheck"><input type="checkbox" checked=${gate} onChange=${() => setGate(!gate)}/> Wait for my OK before the next step</label>`}
    ${!init && !fixed && html`<div class="asrow"><label>Where<select id="sf-pos" class="search" value=${pos} onChange=${(e) => setPos(e.target.value)}><option value="0">At the start</option>${Array.from({ length: max }, (_, i) => html`<option value=${String(i + 1)}>After step ${i + 1}</option>`)}</select></label></div>`}
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" disabled=${!name.trim()} onClick=${save}>${init ? 'Save step' : 'Add step'}</button><button class="btn ghost" onClick=${onCancel}>Cancel</button></div>
  </div>`;
}

function Flow({ S, A, steps, onChange, editing, sources, inputs, output, tsReq }) {
  const [form, setForm] = useState(null); // {mode:'add', at} | {mode:'edit', i}
  const sk = (id) => S.skills.find((s) => s.id === id);
  const save = (st, pos, f) => { const ns = steps.slice(); if (f.mode === 'edit') ns[f.i] = st; else ns.splice(pos, 0, st); onChange(ns); setForm(null); };
  const move = (i, d) => { const ns = steps.slice(); const j = i + d; if (j < 0 || j >= ns.length) return; [ns[i], ns[j]] = [ns[j], ns[i]]; onChange(ns); };
  const ins = (at) => editing && html`<div class="fins">${form && form.mode === 'add' && form.at === at ? html`<${StepForm} S=${S} A=${A} fixed=${true} max=${steps.length} onSave=${(st) => save(st, at, form)} onCancel=${() => setForm(null)}/>` : html`<button class="finsbtn" aria-label=${'Add a step here'} onClick=${() => setForm({ mode: 'add', at })}>${I('plus')} Add a step here</button>`}</div>`;
  const ins2 = (at) => editing ? ins(at) : html`<div class="fline"></div>`;
  return html`<div class="flow">
    <div class="fstart"><span class="fnode start">${I('send')}</span><div class="fbody"><span class="fkind">Starts when</span>
      ${sources.map(([k, where, what]) => html`<div class="fsrc"><${SrcTag} src=${[k, where]}/><span class="desc">${what}</span>${k === 'coupa' && !S.access.coupa ? html`<button class="btn ghost sm" onClick=${() => A.toggleAccess('coupa')}>Connect</button>` : ''}</div>`)}
      <div class="fsrc"><span class="srctag">${I('chat')} Or you run it</span><span class="desc">From chat, Home, or the Run button</span></div></div></div>
    ${steps.map((st, i) => { const [name, who, id, desc, o0] = st; const o = o0 || {}; const s = id && sk(id); const gather = isGather(st); const k = who in WHO ? who : 'gap';
      return html`${i === 0 ? ins2(0) : ''}
      <div class=${'fstep ' + k + (gather ? ' gather' : '')}>
        <span class=${'fnode ' + k}>${I(gather ? 'check' : STEP_ICON[k])}</span>
        <div class="fbody">
          ${form && form.mode === 'edit' && form.i === i ? html`<${StepForm} S=${S} A=${A} init=${st} max=${steps.length} onSave=${(ns) => save(ns, -1, form)} onCancel=${() => setForm(null)}/>` : html`
          <div class="ftop"><span class="fnum">Step ${i + 1}</span><span class=${'who ' + k}>${gather ? 'Tend checks' : WHO[k][0]}</span>${o.when ? html`<span class="fwhen">${o.when}</span>` : ''}
            ${editing && html`<span class="fedit"><button class="iconbtn sm" aria-label="Move up" disabled=${i === 0} onClick=${() => move(i, -1)}>\u2191</button><button class="iconbtn sm" aria-label="Move down" disabled=${i === steps.length - 1} onClick=${() => move(i, 1)}>\u2193</button><button class="btn ghost sm" onClick=${() => setForm({ mode: 'edit', i })}>Edit</button><button class="iconbtn sm" aria-label=${'Remove ' + name} onClick=${() => onChange(steps.filter((_, j) => j !== i))}>${I('x')}</button></span>`}</div>
          <b class="fname">${name}</b>
          ${desc && html`<span class="desc">${desc}</span>`}
          ${gather && inputs.length > 0 && html`<div class="finputs">${inputs.map(([n, fmt, from, req]) => { const r = tsReq && /Timesheet/.test(n) ? 'Required' : req; return html`<span class=${'inchip' + (r === 'Required' ? ' req' : '')} title=${from}><b>${n}</b> ${fmt}. ${r}${n === 'Purchase order' && !S.access.coupa ? ', asks you (no Coupa)' : ''}</span>`; })}
            <span class="desc" style="font-size:12.5px;width:100%">Missing something required? It stops and asks you. Something optional? It carries on and marks what it couldn\u2019t check.</span></div>`}
          <div class="fmeta">
            ${s && html`<button class="skillchip" style="border:0;cursor:pointer" onClick=${() => A.go('skill', { skillId: id, skillTab: 'overview' })}>${I('leaf')} ${s.name} ${vs(s.v)}</button>`}
            ${(k === 'gap' || (k === 'skill' && !s)) && html`<button class="btn sm" onClick=${() => A.go('newskill')}>${id === 'license' ? 'Fork a skill for this step' : 'Create a skill for this step'}</button>`}
            ${o.out && html`<span class="fout">Produces: ${o.out}</span>`}
          </div>`}
        </div>
      </div>
      ${o.gate && who !== 'you' && !gather ? html`<div class="fgate"><span>Waits for your OK</span></div>` : ''}
      ${ins2(i + 1)}`; })}
    <div class="fend"><span class="fnode end">${I('check')}</span><div class="fbody"><span class="fkind">You get</span><span>${output}</span></div></div>
  </div>`;
}

const OUT = { good: ['Ran well', 'ok'], fixed: ['Needed a fix', 'warn'], issue: ['Open problem', 'bad'] };
function WorkflowPage({ S, A, up }) {
  const w = WORKFLOWS.concat(S.ob.added).find((x) => x.id === S.wfId) || WORKFLOWS[0];
  const D = wfDetail(S, w);
  const [pref, setPref] = useState('');
  const [edit, setEdit] = useState(false);
  const sk = (id) => S.skills.find((s) => s.id === id);
  const steps = detailSteps(S, w);
  const c = wfCoverage(S, w);
  const skillIds = steps.map((x) => x[2]).filter(Boolean);
  const mem = S.memory[S.persona];
  const skillPrefs = mem.skill.map((x, i) => [x, i]).filter(([x]) => skillIds.includes(x.skill));
  const own = S.wfPrefs[w.id] || [];
  const runs = runsFor(S, w);
  const counts = { good: 0, fixed: 0, issue: 0 }; runs.forEach((r) => counts[r.outcome]++);
  const bad = runs.filter((r) => r.outcome !== 'good');
  const props = (S.updates[S.persona] || []).filter((x) => x.k === 'prop' && (x.wf || 'nda') === w.id && x.apply === 'v15');
  const wprops = (WFPROPS[w.id] || []).filter((x) => S.day >= x.from);
  const tsReq = S.wfPropState['w-ts'] === 'done';
  const rules = D.rules.concat(w.id === 'nda' && sk('nda').v >= 5 ? ['Changed bank details go to Treasury to verify (from v1.5)'] : []);
  const openProps = props.filter((x) => x.state === 'open').length + wprops.filter((x) => !S.wfPropState[x.id]).length;
  return html`<div class="scrollarea"><div class="wrap wide">
    <button class="btn ghost" style="padding-left:0" onClick=${() => A.go('skills')}>All workflows</button>
    <div class="wfdhead">
      <span class="wfic">${I('flow')}</span>
      <div style="flex:1;min-width:0"><h1>${w.name}${w.isNew ? html` <span class="pill">New this month</span>` : ''}</h1><p class="sub" style="margin:2px 0 0">${w.ev}</p></div>
      ${w.id === 'nda' && S.trust.nda.st === 'trusted' && html`<button class=${'switch' + (S.ahead ? ' on' : '')} role="switch" aria-checked=${S.ahead} onClick=${A.toggleAhead}><i></i> Auto-run</button>`}
      <button class="btn" onClick=${() => A.toast('Shared with Operations. Colleagues get the steps and skills, not your preferences.')}>${I('users')} Share with team</button>
      <button class="btn pri" onClick=${() => A.runWorkflow(w.id)}>${I('send')} Run workflow</button>
    </div>

    <div class="hband">
      ${runs.length ? html`<div class="hbstrip" aria-label="Recent runs, oldest to newest">${runs.slice().reverse().map((r) => html`<i class=${OUT[r.outcome][1]} title=${r.t + ': ' + OUT[r.outcome][0]}></i>`)}</div>
      <div class="hbstat"><b>${counts.good}</b><span>ran well</span></div><div class="hbstat"><b>${counts.fixed}</b><span>needed a fix</span></div><div class=${'hbstat' + (counts.issue ? ' badtxt' : '')}><b>${counts.issue}</b><span>open problem${counts.issue === 1 ? '' : 's'}</span></div>` : html`<span class="desc">No runs yet.</span>`}
      <div class="hbstat"><b>${c[0]} of ${c[1]}</b><span>${w.per ? 'this week' : 'this month'} with Tend</span></div>
      <div class="hbstat"><b>${D.time[0]}</b><span>typical, was ${D.time[1]}</span></div>
    </div>

    <div class="wfdgrid">
      <div class="wfdmain">
        <section class="panel flowpanel"><div class="qh" style="margin:0"><h2>How it works</h2><button class="btn ${edit ? 'pri' : ''}" style="margin-left:auto" onClick=${() => { if (!S.wfCustom[w.id]) up((n) => { n.wfCustom[w.id] = steps; }); setEdit(!edit); }}>${edit ? 'Done editing' : 'Edit steps'}</button></div>
          <p class="sub">${edit ? 'Add a step anywhere, edit what each step does, or reorder them.' : 'What happens on every run, in order.'}</p>
          <div class="flegend"><span><span class="fnode xs tend">${I('spark')}</span>Tend, automatically</span><span><span class="fnode xs skill">${I('leaf')}</span>A skill</span><span><span class="fnode xs you">${I('users')}</span>You</span><span><span class="gatechip">Waits</span>Pauses for you</span></div>
          <${Flow} S=${S} A=${A} steps=${steps} editing=${edit} onChange=${(ns) => up((n) => { n.wfCustom[w.id] = ns; })} sources=${D.sources} inputs=${D.inputs} output=${D.output} tsReq=${tsReq}/>
        </section>
      </div>

      <div class="wfdside">
        <section class=${'panel' + (bad.some((r) => r.outcome === 'issue') || openProps ? ' attn' : '')}><div class="qh" style="margin:0"><h2>Needs attention</h2>${openProps ? html`<span class="desc">${openProps} suggestion${openProps > 1 ? 's' : ''}</span>` : ''}</div>
          ${bad.length > 0 && html`<h3 class="h3">What didn\u2019t go well</h3>${bad.map((r) => html`<div class="badrow"><span class=${'dot ' + OUT[r.outcome][1]}></span><div><b>${r.t}</b> <span class="pill warnpill">${r.cat || OUT[r.outcome][0]}</span><p class="desc" style="font-size:13px;margin-top:2px">${r.why}</p></div></div>`)}`}
          <h3 class="h3">Improve this workflow</h3>
          ${wprops.length === 0 && props.length === 0 && html`<p class="desc" style="font-size:13px">No suggestions right now. Tonight\u2019s run will look again.</p>`}
          ${props.map((x) => html`<div class="ritem"><span class="ic">${I('spark')}</span><div><div>${x.t}</div><div class="imptag">${x.tag}</div><div class="racts">${x.state === 'open' ? html`<button class="btn pri" onClick=${() => A.prop(x.id, true)}>Accept</button><button class="btn ghost" onClick=${() => A.prop(x.id, false)}>Not now</button>` : html`<span class="desc" style="font-size:13px">${x.res}</span>`}</div></div></div>`)}
          ${wprops.map((x) => { const st = S.wfPropState[x.id]; return html`<div class="ritem"><span class="ic">${I('spark')}</span><div><div>${x.t}</div><div class="desc" style="font-size:13px;margin-top:2px">${x.d}</div><div class="imptag">${x.tag}</div><div class="racts">${!st ? html`<button class="btn pri" onClick=${() => A.wfProp(w.id, x.id, true)}>Accept</button><button class="btn ghost" onClick=${() => A.wfProp(w.id, x.id, false)}>Not now</button>` : html`<span class="desc" style="font-size:13px;color:${st === 'done' ? 'var(--moss)' : 'var(--muted)'}">${st === 'done' ? 'Done. The workflow is updated.' : 'Not applied.'}</span>`}</div></div></div>`; })}
        </section>

        <section class="panel"><h2>Recent runs</h2><p class="sub">Open one to see each step</p>
          ${runs.length ? runs.map((r, i) => { const k = w.id + i; const open = S.runOpen === k; return html`<div class=${'runitem' + (open ? ' open' : '')}>
            <button class="runhead" onClick=${() => up((n) => { n.runOpen = open ? null : k; })} aria-expanded=${open}><span class=${'dot ' + OUT[r.outcome][1]}></span><span class="rt"><b>${r.t}</b><small>${r.when}${r.auto ? ', auto-run' : ''}. ${r.result}</small></span><span class="desc" style="font-size:12.5px">${OUT[r.outcome][0]}</span></button>
            ${open && html`<div class="runbody">
              <div class="kvrow"><span>Inputs</span><span>${r.inputs[0]} of ${r.inputs[1]} found${r.inputs[2] ? '. ' + r.inputs[2] : ''}</span></div>
              <div class="kvrow"><span>Steps</span><span>${r.steps.map((x) => html`<span class="stepline">${I('check')} ${x}</span>`)}</span></div>
              <div class="kvrow"><span>Time</span><span>${r.dur}</span></div>
              <div class="kvrow"><span>What happened</span><span>${r.why}</span></div>
              ${r.chat && html`<button class="btn" style="margin-top:8px;justify-self:start" onClick=${() => up((n) => { n.view = 'chat'; n.chatId = r.chat; })}>Open the chat</button>`}
            </div>`}</div>`; }) : html`<p class="desc">No runs yet.</p>`}
        </section>

        <section class="panel"><h2>How you like it done</h2><p class="sub">Your preferences for this workflow. Only you see them</p>
          ${own.map((x, i) => html`<div class="memi" style="padding:9px 0;border:0;border-bottom:1px solid var(--line)"><div>${x.t}<small>${x.src}${x.when ? ', ' + x.when : ''}</small></div><button class="btn ghost" onClick=${() => A.delPref(w.id, i)}>Delete</button></div>`)}
          ${skillPrefs.map(([x, i]) => html`<div class="memi" style="padding:9px 0;border:0;border-bottom:1px solid var(--line)"><div>${x.t}<small>For ${sk(x.skill) ? sk(x.skill).name : x.skill}. ${x.src}${x.st === 'learned' ? '. Waiting for your OK' : ''}</small>${x.conflict && html`<small style="color:var(--amber)">May conflict with \u201c${x.conflict}\u201d in your twin. This one wins here.</small>`}</div>${x.st === 'learned' ? html`<button class="btn pri" onClick=${() => A.confirmMem('skill', i)}>Confirm</button>` : html`<button class="btn ghost" onClick=${() => A.forget('skill', i)}>Delete</button>`}</div>`)}
          ${!own.length && !skillPrefs.length && html`<p class="desc">None yet. When you change results the same way a few times, Tend suggests a preference.</p>`}
          <div class="agentedit" style="margin-top:10px"><input id="wf-pref" placeholder="e.g. Always copy the budget owner" value=${pref} onInput=${(e) => setPref(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && pref.trim()) { A.addPref(w.id, pref.trim()); setPref(''); } }} aria-label="Add a preference"/><button class="btn" disabled=${!pref.trim()} onClick=${() => { A.addPref(w.id, pref.trim()); setPref(''); }}>Add</button></div>
        </section>

        ${rules.length > 0 && html`<section class="panel"><h2>Rules</h2><p class="sub">Limits every run follows</p>${rules.map((r) => html`<div class="rulerow">${I('shield')} <span>${r}</span></div>`)}</section>`}
      </div>
    </div>
  </div></div>`;
}

function SuggestedWf({ S, A }) {
  const list = SUGG_WF.filter((x) => S.day >= x.from && !S.wfSugDone.includes(x.id));
  if (!list.length) return null;
  return html`<section class="suggested">
    <div class="sughead"><span class="sugbadge">${I('spark')} Suggested</span><h2>Work Tend spotted that isn\u2019t set up yet</h2></div>
    <p class="desc" style="margin:2px 0 4px">Found by the overnight run in your email and chats. Set one up and new work like it shows up on Home with the right steps.</p>
    ${list.map((x) => html`<div class="sugcard"><div style="flex:1;min-width:0"><b>${x.name}</b><span class="desc">${x.ev}</span><span class="sugsteps">${x.steps.map(([st]) => st).join(' \u2192 ')}</span></div>
      <button class="btn sugbtn" onClick=${() => A.draftWf(x.id)}>Set it up</button><button class="btn ghost" onClick=${() => A.dismissWf(x.id)}>Not mine</button></div>`)}
  </section>`;
}

function draftSteps(text) {
  if (/vendor setup|bank|w-9|onboard/i.test(text)) return SUGG_WF[0].steps;
  if (/true-up|year-end/i.test(text)) return SUGG_WF[1].steps;
  return [['Gather the inputs', 'tend', null, 'Collects what the steps need'], [text.trim() ? text.trim().replace(/\.$/, '') : 'Do the work', 'gap', null, 'No skill yet'], ['Review and finish', 'you', null, 'You check the result']];
}
function NewWorkflow({ S, A, up }) {
  const d = S.wfDraft || {};
  const [name, setName] = useState(d.name || '');
  const [desc, setDesc] = useState(d.ev || '');
  const [steps, setSteps] = useState(d.steps || []);
  const [src, setSrc] = useState(d.src || { outlook: true });
  const [inputs, setInputs] = useState(d.inputs || []);
  const [inName, setInName] = useState('');
  const [inFmt, setInFmt] = useState('PDF');
  return html`<div class="scrollarea"><div class="wrap">
    <button class="btn ghost" style="padding-left:0" onClick=${() => A.go('skills')}>All workflows</button>
    <h1 class="hello" style="margin-top:6px">${d.id ? 'Set up a suggested workflow' : 'Create a workflow'}</h1>
    <p class="sub">Describe the work. Tend drafts the steps from how you\u2019ve done it before; you adjust them.</p>
    <section class="panel" style="margin-top:18px"><h2>The work</h2>
      <div class="formgrid">
        <label>Name<input id="wf-name" class="search" value=${name} onInput=${(e) => setName(e.target.value)} placeholder="e.g. Vendor setup and bank changes"/></label>
        <label>What it is, in a sentence<input id="wf-desc" class="search" value=${desc} onInput=${(e) => setDesc(e.target.value)} placeholder="e.g. New vendors send a form, a W-9 and a bank letter; I check them and set the vendor up"/></label>
      </div>
      ${!steps.length && html`<button class="btn pri" style="margin-top:12px" disabled=${!name.trim() && !desc.trim()} onClick=${() => setSteps(draftSteps(name + ' ' + desc))}>${I('spark')} Draft the steps</button>`}
    </section>
    ${steps.length > 0 && html`<section class="panel flowpanel" style="margin-top:16px"><h2>How it works</h2><p class="sub">Tend drafted these steps. Add a step anywhere, edit what each one does, or reorder them.</p><${Flow} S=${S} A=${A} steps=${steps} editing=${true} onChange=${setSteps} sources=${Object.keys(src).filter((k) => src[k]).map((k) => [k, '', 'New work like this'])} inputs=${inputs} output=${desc || 'Tend will learn this as you work.'} tsReq=${false}/></section>
    <section class="panel" style="margin-top:16px"><h2>Inputs it needs</h2><p class="sub">Checked before every run</p>
      <table class="wfdtab"><tbody>${inputs.map(([n, fmt, from, req], i) => html`<tr><td><b>${n}</b></td><td class="desc">${fmt}</td><td class="desc">${from}</td><td><span class=${'req' + (req === 'Required' ? ' on' : '')}>${req}</span></td><td><button class="iconbtn sm" aria-label=${'Remove ' + n} onClick=${() => setInputs(inputs.filter((_, j) => j !== i))}>${I('x')}</button></td></tr>`)}</tbody></table>
      <div class="asrow" style="margin-top:10px"><input id="in-name" class="search" placeholder="Add an input, e.g. Signed contract" value=${inName} onInput=${(e) => setInName(e.target.value)}/><select id="in-fmt" class="search" value=${inFmt} onChange=${(e) => setInFmt(e.target.value)}><option>PDF</option><option>Excel</option><option>Email</option><option>Coupa record</option><option>Text</option></select><button class="btn" disabled=${!inName.trim()} onClick=${() => { setInputs(inputs.concat([[inName.trim(), inFmt, 'Attached or looked up', 'Required']])); setInName(''); }}>Add input</button></div>
    </section>
    <section class="panel" style="margin-top:16px"><h2>Where the work comes from</h2><div class="chips" style="margin-top:8px">${Object.keys(SRC).filter((k) => k !== 'tend').map((k) => html`<label class=${'chip' + (src[k] ? ' on' : '')}><input type="checkbox" checked=${!!src[k]} onChange=${() => setSrc({ ...src, [k]: !src[k] })}/> ${SRC[k][1]}</label>`)}</div></section>
    <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap"><button class="btn pri" disabled=${!name.trim()} onClick=${() => A.createWf({ sid: d.id, name: name.trim(), ev: desc.trim(), steps, src, inputs })}>Create workflow</button><button class="btn ghost" onClick=${() => A.go('skills')}>Cancel</button></div>`}
  </div></div>`;
}

/* ---------- twin ---------- */
const ACCESS = [['outlook', 'Outlook', 'Your mail and the AP inbox. Read and draft, never send'], ['teams', 'Teams', 'Messages that mention you. Read only'], ['sharepoint', 'SharePoint', 'Contracts and statements. Read only'], ['coupa', 'Coupa', 'Purchase orders and receipts. Read only'], ['erp', 'ERP payments', 'Payment runs and bank confirmations. Read only'], ['cal', 'Calendar', 'Your meetings and the close checklist']];
function Twin({ S, A, up, u }) {
  const m = S.memory[S.persona];
  const [tab, setTab] = useState('knows');
  const pend = [];
  ['work', 'all', 'recent'].forEach((k) => m[k].forEach((x, i) => { if (x.st === 'learned') pend.push([k, i, x]); }));
  const Row = ({ k, x, i }) => html`<div class="memi"><div>${x.t}<small>${x.src}, ${x.when}${x.used != null ? `. Used in ${x.used} answer${x.used === 1 ? '' : 's'} this month` : ''}${x.exp ? '. ' + x.exp : ''}</small>${x.conflict && html`<small style="color:var(--amber)">A workflow preference says \u201c${x.conflict}\u201d. That one wins inside the workflow.</small>`}</div><span style="display:flex;gap:6px;align-items:start">${x.st === 'learned' ? html`<button class="btn pri" onClick=${() => A.confirmMem(k, i)}>Confirm</button>` : ''}<button class="btn ghost" onClick=${() => A.forget(k, i)}>Delete</button></span></div>`;
  const wfs = S.persona === 'sarah' ? myWorkflows(S) : WORKFLOWS.slice(0, 2);
  const lark = S.chats.find((c) => c.user === 'sarah' && c.nda === 'larkspur');
  const corv = S.chats.find((c) => c.user === 'sarah' && c.nda === 'corvane');
  const log = [
    ...(corv ? [[DAYS[corv.day] || 'Tue', '07:16', 'Read the Halyard Facilities invoice from the AP inbox', 'Outlook'], [DAYS[corv.day] || 'Tue', '07:17', S.access.coupa ? 'Looked up PO-22904' : 'Asked you for the PO: no Coupa access', S.access.coupa ? 'Coupa' : 'Chat']] : []),
    ...(S.skills.find((s) => s.id === 'nda').v >= 5 ? [['Wed', '06:58', 'Opened a ticket for Treasury: Halyard bank change', 'ServiceNow']] : []),
    ...(lark ? [['Mon', '07:43', 'Read the Brightline invoice from the AP inbox', 'Outlook'], ['Mon', '07:44', S.access.coupa ? 'Looked up PO-22817 and the vendor record' : 'Looked up the vendor record. Asked you for the PO', S.access.coupa ? 'Coupa' : 'Vendor list']] : []),
    ['Mon', '07:40', 'Read 6 new emails in the AP inbox and sorted them into your workflows', 'Outlook'],
    ['Mon', '07:31', 'Read Priya\u2019s question in Teams', 'Teams'],
    ['Sun', '21:00', 'Overnight run: no changes', 'Tend']
  ];
  return html`<div class="scrollarea"><div class="wrap">
    <div class="pagehead"><h1>Your twin</h1></div>
    <p class="sub" style="max-width:66ch">Your twin knows how you work and acts only with the access you give it. It checks and drafts; it never approves, pays or sends for you. Preferences for a specific workflow live on that workflow.</p>
    <div class="callout" style="margin-top:12px;max-width:72ch"><b>Only you can give it work</b><span>Colleagues can\u2019t ask your twin for anything or see what it knows. To share how you work, share a workflow: they get its steps and skills, not your preferences. Work for a whole team goes to a team teammate.</span></div>
    <div class="tabs" role="tablist">${[['knows', 'What it knows'], ['access', 'Access'], ['activity', 'Activity']].map(([k, l]) => html`<button role="tab" aria-selected=${tab === k} class=${'tab' + (tab === k ? ' on' : '')} onClick=${() => setTab(k)}>${l}</button>`)}</div>

    ${tab === 'knows' && html`<div class="homegrid" style="margin-top:0">
      ${pend.length > 0 && html`<section class="panel" style="border-color:var(--amber)"><h2>Waiting for your OK</h2>${pend.map(([k, i, x]) => html`<${Row} k=${k} x=${x} i=${i}/>`)}</section>`}
      <section class="sec"><h2>About you and your work</h2><p class="desc" style="margin:-6px 0 10px">Role, team, who you work with, your limits</p><div class="list mem">${m.work.map((x, i) => html`<${Row} k="work" x=${x} i=${i}/>`)}</div></section>
      <section class="sec"><h2>How you like things, everywhere</h2><p class="desc" style="margin:-6px 0 10px">Your general style. Workflow preferences can override these</p><div class="list mem">${m.all.length ? m.all.map((x, i) => html`<${Row} k="all" x=${x} i=${i}/>`) : html`<div class="memi"><span class="desc">Nothing yet.</span></div>`}</div></section>
      <section class="sec"><div style="display:flex;align-items:baseline;gap:10px"><h2>Right now</h2>${m.recent.length > 0 && html`<button class="btn ghost" style="margin-left:auto" onClick=${() => up((n) => { n.memory[n.persona].recent = []; })}>Clear</button>`}</div><p class="desc" style="margin:-6px 0 10px">What you\u2019re in the middle of. Clears after 30 days</p><div class="list mem">${m.recent.length ? m.recent.map((x, i) => html`<${Row} k="recent" x=${x} i=${i}/>`) : html`<div class="memi"><span class="desc">Nothing right now.</span></div>`}</div></section>
      <section class="sec"><h2>Preferences in your workflows</h2><div class="list">${wfs.map((w) => { const n = (S.wfPrefs[w.id] || []).length + m.skill.filter((x) => w.steps.some((st) => st[1] === x.skill)).length; return html`<button class="lrow" style="width:100%;text-align:left;cursor:pointer;background:none;border:0;border-bottom:1px solid var(--line)" onClick=${() => A.go('workflow', { wfId: w.id })}><span class="t"><b>${w.name}</b><br/><small>${n} preference${n === 1 ? '' : 's'}</small></span><span class="desc">Open</span></button>`; })}</div></section>
      <div class="callout warn"><b>Never stored</b><span>Document text, bank account numbers, invoice amounts, anything that could be material non-public information, and facts about other people beyond the names you work with.</span></div>
    </div>`}

    ${tab === 'access' && html`<div style="margin-top:4px"><div class="list">${ACCESS.map(([k, name, what]) => html`<div class="lrow"><span class="t"><b>${name}</b><br/><small>${what}</small></span><button class=${'switch' + (S.access[k] ? ' on' : '')} role="switch" aria-checked=${!!S.access[k]} onClick=${() => A.toggleAccess(k)}><i></i> ${S.access[k] ? 'On' : 'Off'}</button></div>`)}</div>
      <div class="callout" style="margin-top:14px"><b>What it can never do</b><span>Approve or pay an invoice, send an email, change a vendor record, or see another person\u2019s data. Each action is logged under Activity.</span></div></div>`}

    ${tab === 'activity' && html`<div style="margin-top:4px"><p class="desc" style="margin-bottom:10px">Everything your twin did, newest first. Kept for audit.</p><div class="list">${log.map(([d, t, what, where]) => html`<div class="lrow"><span class="desc" style="width:84px;flex:none">${d} ${t}</span><span class="t">${what}</span><span class="pill">${where}</span></div>`)}</div></div>`}
  </div></div>`;
}

/* ---------- dashboard ---------- */
const FUNNELS = {
  nda: { cov: '58%', rows: [['Eligible', 18, ''], ['Aware', 16, 'Two never saw it on Home'], ['Tried', 14, 'Unsure it was cleared for facilities vendors'], ['Got a result', 14, ''], ['Accepted', 12, 'Wrong rule on payment terms'], ['Came back within 7 days', 10, ''], ['Habit', 6, 'Low invoice volume for three people']] },
  summarize: { cov: 'No task source yet', rows: [['Eligible', 63, ''], ['Aware', 52, 'Not featured outside Operations'], ['Tried', 41, ''], ['Got a result', 40, ''], ['Accepted', 26, 'Used for invoices: wrong skill'], ['Came back within 7 days', 18, ''], ['Habit', 8, '']] },
  cashbreak: { cov: '71%', rows: [['Eligible', 24, ''], ['Aware', 23, ''], ['Tried', 22, ''], ['Got a result', 21, 'Missing custodian statement'], ['Accepted', 17, 'FX tolerance, fixed in v1.5'], ['Came back within 7 days', 15, ''], ['Habit', 11, '']] }
};
function Dashboard({ S, A, up }) {
  const tab = S.dashTab;
  const F = FUNNELS[S.dashSkill]; const max = F.rows[0][1];
  const log = S.skills.flatMap((s) => s.timeline.filter((t) => t.thisWeek).map((t) => ({ ...t, skill: s.name, sid: s.id }))).concat([{ skill: 'Explain a cash break', sid: 'cashbreak', v: 5, change: 'FX tolerance 5 bps', src: 'Overnight, from 4 people\u2019s edits', check: 'All still right', when: '4 days ago' }]);
  const ba = { 4: ['76%', '81%'], 5: ['81%', '84%'], 6: ['84%', '85%'] };
  const bar = (v, m) => html`<span class="track"><i style=${'width:' + v / m * 100 + '%'}></i></span>`;
  return html`<div class="scrollarea"><div class="wrap wide">
    <div class="pagehead"><h1>Adoption</h1><span class="desc">Operations, Legal and Compliance. Sample data; definitions in the Metrics tab of the spec.</span></div>
    <div class="tabs" role="tablist" style="margin-top:0">${[['overview', 'Overview'], ['funnel', 'Funnel'], ['quality', 'Quality and learning'], ['people', 'People and opportunities']].map(([k, l]) => html`<button role="tab" aria-selected=${tab === k} class=${'tab' + (tab === k ? ' on' : '')} onClick=${() => up((n) => { n.dashTab = k; })}>${l}</button>`)}</div>

    ${tab === 'overview' && html`<div class="homegrid" style="margin-top:0">
      <div class="stats">
        <div class="stat"><b>58%</b><span>Of Operations\u2019 vendor invoices were checked with a skill (coverage), up from 31% a month ago</span></div>
        <div class="stat"><b>41 of 63</b><span>Eligible people used a skill this week</span></div>
        <div class="stat"><b>${log.length}</b><span>Skill changes this week, ${log.filter((l) => l.undone).length} undone, all checked</span></div>
      </div>
      <div class="dgrid">
        <section class="panel"><h2>Coverage by team</h2><p class="sub">Share of eligible tasks done with a skill</p>
          ${[['Compliance: pre-clearance', 72], ['Operations: cash breaks', 71], ['Operations: vendor invoices', 58], ['Operations: vendor statements', 22]].map(([k, v]) => html`<div class="frow" style="margin-bottom:8px"><span>${k}</span>${bar(v, 100)}<span class="n">${v}%</span></div>`)}
        </section>
        <section class="panel"><h2>Outcomes</h2><p class="sub">One measure per function, median this month versus before</p>
          <table><thead><tr><th>Function</th><th>Measure</th><th>Now</th><th>Before</th></tr></thead><tbody>
            <tr><td>Operations</td><td>Invoice received to approved</td><td class="up">1.6 days</td><td>4.2 days</td></tr>
            <tr><td>Compliance</td><td>Pre-clearance request to answer</td><td class="up">6 min</td><td>2.1 h</td></tr>
            <tr><td>Operations</td><td>Cash break opened to resolved</td><td class="up">5.2 h</td><td>7.9 h</td></tr>
          </tbody></table>
        </section>
      </div>
    </div>`}

    ${tab === 'funnel' && html`<div class="dgrid">
      <section class="panel span2"><h2>Where people stall</h2><p class="sub">This week, by skill, with the main reason at each drop</p>
        <div class="skillsel">${[['nda', 'Check a vendor invoice'], ['summarize', 'Summarize a document'], ['cashbreak', 'Explain a cash break']].map(([k, l]) => html`<button class=${S.dashSkill === k ? 'on' : ''} onClick=${() => up((n) => { n.dashSkill = k; })}>${l}</button>`)}</div>
        <div class="funnel">${F.rows.map(([k, v, why], i) => html`<div class="frow"><span>${k}${why && html`<small>${why}</small>`}</span>${bar(v, max)}<span class="n">${v}${i > 0 ? html`<small>${Math.round(v / F.rows[i - 1][1] * 100)}%</small>` : ''}</span></div>`)}</div>
        <p class="desc" style="margin-top:12px">Coverage: <b>${F.cov}</b> of the matching tasks people received.</p>
      </section>
      <section class="panel span2"><h2>Return rate by first-use week</h2><p class="sub">Check a vendor invoice</p>
        <table><thead><tr><th>First used</th><th>People</th><th>Came back in week 2</th><th>Habit by week 4</th></tr></thead><tbody>
          ${[['1 Dec', 6, '67%', '50%'], ['8 Dec', 5, '80%', '40%'], ['15 Dec', 7, '71%', 'Too early'], ['22 Dec', 4, 'Too early', 'Too early']].map((r) => html`<tr>${r.map((c) => html`<td>${c}</td>`)}</tr>`)}
        </tbody></table>
      </section>
    </div>`}

    ${tab === 'quality' && html`<div class="homegrid" style="margin-top:0">
      <div class="stats">
        <div class="stat"><b>14 h</b><span>Median from first flag to an applied fix</span></div>
        <div class="stat"><b>64%</b><span>Of skill-gap signals fixed within 7 days</span></div>
        <div class="stat"><b>88%</b><span>Judge verdicts that match the expert-checked set</span></div>
      </div>
      <div class="dgrid">
        <section class="panel"><h2>Why answers were not right</h2><p class="sub">All skills, this week</p>
          ${[['Missing context', 14, 'Fixed by checklists and tips'], ['Skill gap', 9, 'Fixed overnight'], ['Wrong skill', 7, 'Sharpen descriptions'], ['Preference', 6, 'Saved to memory'], ['Quality', 2, 'Caught by quote checks']].map(([k, v, h]) => html`<div class="frow" style="margin-bottom:8px"><span>${k}<small>${h}</small></span>${bar(v, 14)}<span class="n">${v}</span></div>`)}
        </section>
        <section class="panel"><h2>The fix loop</h2><p class="sub">Changes proposed this week</p>
          ${[['Applied after checks', log.filter((l) => !l.undone).length], ['Held by checks or approval', 1], ['Undone within 7 days', log.filter((l) => l.undone).length]].map(([k, v]) => html`<div class="frow" style="margin-bottom:8px"><span>${k}</span>${bar(v, Math.max(3, log.length))}<span class="n">${v}</span></div>`)}
        </section>
        <section class="panel span2"><h2>What the skills learned</h2><p class="sub">Every change, its source, and the accept rate in the week before and after</p>
          <div style="overflow-x:auto"><table><thead><tr><th>Skill</th><th>Version</th><th>Change</th><th>Source</th><th>Before / after</th><th></th></tr></thead><tbody>
            ${log.map((l) => html`<tr style=${l.undone ? 'opacity:.5' : ''}><td>${l.skill}</td><td>${vs(l.v)}</td><td>${l.change}</td><td>${l.src}</td><td>${l.sid === 'nda' && ba[l.v] ? html`${ba[l.v][0]} / <span class="up">${ba[l.v][1]}</span>` : l.sid === 'cashbreak' ? html`77% / <span class="up">80%</span>` : 'Too early'}</td><td>${l.undone ? 'Undone' : html`<button class="btn" onClick=${() => A.undoSkill(l.sid, l.v)}>Undo</button>`}</td></tr>`)}
          </tbody></table></div>
          ${log.length <= 1 && html`<p class="note" style="margin-top:8px">Run the story as Sarah (Monday and Tuesday, then Run overnight) to see changes appear here.</p>`}
        </section>
      </div>
    </div>`}

    ${tab === 'people' && html`<div class="dgrid">
      <section class="panel"><h2>Champions</h2><p class="sub">Whose fixes and skills helped the most people</p>
        <table><tbody>
          <tr><td>Sarah Chen</td><td>${Math.max(S.helped, 1)} colleagues helped by her fixes; 14 runs</td></tr>
          <tr><td>Priya Nair</td><td>Created Match a vendor statement; used by 6 people</td></tr>
          <tr><td>Tom Becker (Ops)</td><td>4 fixes to Explain a cash break</td></tr>
        </tbody></table>
      </section>
      <section class="panel"><h2>Tried once, didn\u2019t return</h2><p class="sub">Names shown because everyone here is made up</p>
        <table><tbody>
          <tr><td>Jordan Lee</td><td>Summarize a document. Last reason: wrong skill</td></tr>
          <tr><td>Ana Ruiz</td><td>Check a vendor invoice. Didn\u2019t know which PO to pick</td></tr>
          <tr><td>Ben Okafor</td><td>Explain a cash break. Left after 40 seconds</td></tr>
        </tbody></table>
      </section>
      <section class="panel"><h2>Where the pull is</h2><p class="sub">Repeated asks with no skill, and tasks with low coverage</p>
        <table><tbody>
          <tr><td>\u201cCheck this credit note\u201d</td><td>6 asks by 4 people. <button class="btn" onClick=${() => A.go('newskill')}>Fork a skill</button></td></tr>
          <tr><td>\u201cExplain this vendor contract renewal\u201d</td><td>4 asks by 2 people</td></tr>
          <tr><td>Vendor statements (Operations)</td><td>22% coverage; skill exists but few know it</td></tr>
        </tbody></table>
      </section>
      <section class="panel"><h2>Core AI picks</h2><p class="sub">Featured on Home for each team</p>
        <div style="display:grid;gap:10px">${Object.keys(S.feed).map((team) => html`<label style="display:grid;gap:4px"><span class="desc">${team}</span><select id=${'feed-' + team} class="search" value=${S.feed[team]} onChange=${(e) => up((n) => { n.feed[team] = e.target.value; })}>${S.skills.map((s) => html`<option value=${s.id}>${s.name}</option>`)}</select></label>`)}</div>
      </section>
    </div>`}
  </div></div>`;
}

/* ---------- overnight ---------- */
function Night({ S, A }) {
  const { steps, i } = S.night;
  const done = i >= steps.length;
  return html`<div class="nightov" role="dialog" aria-label="Overnight run"><div class="moon"></div>
    <div class="nightbox">
      <h2>${DAYS[S.day]} night</h2>
      <p class="sub">The overnight run reads the day\u2019s work and improves the skills. Nobody has to write a rule.</p>
      ${steps.map(([t, d], k) => html`<div class=${'nstep' + (k < i ? ' on done' : k === i ? ' on' : '')}><span class="ck">${k < i ? I('check') : ''}</span><div><b>${t}</b><small>${d}</small></div></div>`)}
      <div style="margin-top:24px">${done ? html`<button class="btn pri" onClick=${A.endNight}>Start ${DAYS[Math.min(S.day + 1, 3)]}</button>` : html`<span class="sub">Working\u2026</span>`}</div>
    </div></div>`;
}

/* ---------- boot ---------- */
const root = document.getElementById('app');
root.textContent = '';
const start = (d) => render(html`<${App} init=${d && d.S}/>`, root);
const hot = window.claude && window.claude.hot;
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data || {});
