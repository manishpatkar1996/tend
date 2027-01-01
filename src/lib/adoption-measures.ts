// How each adoption number is captured in practice, where it goes wrong, and what we do about it.
// Shown on Adoption > How we measure; docs/ADOPTION-MEASUREMENT.md has the longer version.

export type Measure = { name: string; definition: string; source: string; pitfalls: string[]; handling: string[] };

export const MEASURES: Measure[] = [
  {
    name: 'Eligible tasks',
    definition: 'Work that a workflow covers, whether or not Tend did it. The denominator for coverage.',
    source: 'The task feed from connected systems (custodian statement inbox, desk questions in Teams, ledger breaks), each item classified to a workflow by rules first, Haiku when rules can\u2019t tell.',
    pitfalls: [
      'Misclassified items inflate or shrink the denominator, so coverage moves for the wrong reason.',
      'Work done outside connected systems (a call, a spreadsheet on a desktop) is invisible.',
      'One statement can arrive twice (email and portal) and count twice.',
    ],
    handling: [
      'Twenty classified items are hand-checked each week; classification precision is shown next to coverage.',
      'Coverage is shown only for workflows with a task source; the rest say \u201cNo task source yet\u201d instead of 0%.',
      'Items are deduplicated by custodian, account and statement date before counting.',
    ],
  },
  {
    name: 'Coverage',
    definition: 'Eligible tasks done with a skill, where the result was accepted (as is or edited) and the item closed.',
    source: 'Runs joined to tasks by item id: run accepted in Tend, then the break cleared in the ledger (ledger timestamp).',
    pitfalls: [
      'Goodhart: people run the skill to tick the box, then redo the work by hand.',
      'Retries and re-runs count the same item several times.',
      'A run accepted but never cleared in the ledger isn\u2019t really done.',
    ],
    handling: [
      'Covered means accepted and closed; a run where over half the findings were changed counts as \u201cdone with help\u201d, not covered.',
      'One item, one count: the last accepted run wins.',
      'The redo rate (edited heavily or cleared by hand after a run) is shown beside coverage; a rise means trust is falling.',
    ],
  },
  {
    name: 'Active people',
    definition: 'Eligible people who ran a workflow or skill to a result this week.',
    source: 'Tend\u2019s event log: a run reaching review, or a skill answer shown.',
    pitfalls: [
      'Vanity: counting logins or Home visits makes the number look healthy while nobody works in Tend.',
      'Holiday and month-end weeks swing it.',
    ],
    handling: [
      'Only results count, never opens.',
      'Shown against workload (eligible tasks that week) and with holiday weeks marked, so a quiet week isn\u2019t read as churn.',
    ],
  },
  {
    name: 'The funnel and the ladder',
    definition: 'Aware, tried, got a result, accepted, came back within 7 days, habit (3 of the last 4 weeks), trusted to run on its own.',
    source: 'Aware: opened the item\u2019s sheet, the skill page or a lesson (an impression alone doesn\u2019t count). The rest from run events and the autonomy setting.',
    pitfalls: [
      'Impressions aren\u2019t awareness: a card scrolled past isn\u2019t seen.',
      'Small groups make percentages jumpy (2 of 3 is 67%).',
      'People who left the team stay in the denominator.',
    ],
    handling: [
      'Awareness needs an action (opened, hovered for two seconds, or asked).',
      'Counts beside every percentage; no percentage under 5 people.',
      'Eligibility is refreshed weekly from the org directory.',
    ],
  },
  {
    name: 'Accepted as is, and quality',
    definition: 'Share of results accepted without edits; edits and flags labelled by cause.',
    source: 'The review card: Accept, status changes, flags with a reason, and the answer to \u201cDid this run do what you needed?\u201d after a run (Partly and No carry a reason). A single skill\u2019s answer (a match Tend made on its own, a draft) has only Accept and Not right, so it is counted on its own, not as a run.',
    pitfalls: [
      'Rubber-stamping: accepting without reading inflates the rate.',
      'People rarely answer feedback questions, and those who do skew negative or positive.',
    ],
    handling: [
      'Time to accept and source opens are logged; a 12-line review accepted in under 10 seconds is marked as not reviewed and excluded.',
      'An expert re-checks 5% of accepted runs; saved answers are replayed against every skill change.',
      'Behaviour (edits, flags, redo) is the main signal; the feedback answer is secondary.',
    ],
  },
  {
    name: 'Time back',
    definition: 'Median handle time per item before Tend minus with Tend, times items done with Tend.',
    source: 'Handle time from the item arriving to it being cleared (inbox and ledger timestamps), measured for 4 weeks before rollout per person.',
    pitfalls: [
      'Self-reported baselines are guesses, usually high.',
      'Means are pulled up by a few hard cases.',
      'Summing across workflows double-counts time when two overlap.',
    ],
    handling: [
      'Baselines come from timestamps, not surveys.',
      'Medians, shown as a range (interquartile), never a single precise figure.',
      'Time is counted per item, once, against the workflow that closed it.',
    ],
  },
  {
    name: 'Outcomes',
    definition: 'One business measure per function, e.g. statement in to breaks cleared for Operations.',
    source: 'Ledger and ticketing timestamps, not Tend\u2019s own logs.',
    pitfalls: [
      'Other changes (a new custodian, a quiet month) move the number on their own.',
      'Leads want to credit the tool for every improvement.',
    ],
    handling: [
      'Compared before and after per person, and against a team that starts later (staggered rollout).',
      'Reported with what else changed that month.',
    ],
  },
  {
    name: 'The fix loop',
    definition: 'Median time from a flag to an applied fix; share of fixes undone within 7 days.',
    source: 'Signals from reviews, proposals from the overnight run, replay results, approvals and undos.',
    pitfalls: [
      'Fast fixes that overfit one statement and break others.',
      'Counting proposals instead of fixes that reached people.',
    ],
    handling: [
      'Every fix is replayed against saved answers before it can apply; the undo rate is the guard on speed.',
      'Only applied fixes count.',
    ],
  },
  {
    name: 'Lantern',
    definition: 'Opens by trigger (opened by hand: what was on screen, such as the statement\u2019s questions, a single skill\u2019s answer or a workflow page), \u201cDid this help?\u201d, actions taken, and stuck runs that were accepted afterwards.',
    source: 'lantern_open, lantern_feedback, lantern_action and lantern_resolved events.',
    pitfalls: [
      'Few people answer \u201cDid this help?\u201d.',
      'A run can get through without Lantern\u2019s help.',
    ],
    handling: [
      'Got the run through is the main measure; helpfulness is a check on individual topics.',
      'Compared with stuck runs where Lantern was closed without an action.',
    ],
  },
  {
    name: 'Privacy',
    definition: 'Who sees which numbers.',
    source: 'Applies to every number above.',
    pitfalls: [
      'If people feel watched, they stop using it, or use it only to look busy.',
    ],
    handling: [
      'People see their own numbers; leads see team totals; groups under 5 are merged.',
      'Names appear only for champions who agreed (this demo shows made-up names).',
      'No individual\u2019s numbers go into performance reviews; this is written into the rollout note.',
    ],
  },
];
