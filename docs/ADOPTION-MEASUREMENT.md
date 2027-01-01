# Measuring adoption in practice

What the Adoption page shows, how each number would be captured in a real deployment, where it goes wrong, and how we handle that. The page's "How we measure" tab shows the same list (`src/lib/adoption-measures.ts`).

## The shape of it

Adoption is measured in three layers, in this order of trust:

1. **Behaviour in Tend**: runs, reviews, edits, flags, Lantern actions. Precise, but only says what happened inside Tend.
2. **The work itself**: task feeds and ledger timestamps from connected systems. Says whether the work got done and how fast, whether or not Tend was used.
3. **What people say**: "Did this run do what you needed?" after a run, "Did this help?" on Lantern. Cheap and sparse, so a check on the other two, never the headline.

## Capturing it

Every event Tend writes carries: who (a stable person id, never shown to leads), team, workflow, skill version, item id (custodian, account, statement date), and timestamps. Connected systems add arrival and closing times for each item.

| Source | What it gives | How often |
|---|---|---|
| Tend's event log (`events`, `runs`, `run_feedback`, `keepers`) | Runs, results, accepts, edits, flags, Lantern, chat answers, cache hits | As it happens |
| Task feed (statement inbox, desk questions, ledger breaks) | Eligible items per workflow, with arrival time | Every 15 minutes |
| Ledger | When each break was cleared | Hourly |
| Org directory | Who's eligible, by team | Weekly |

A weekly job snapshots each measure with the definition version used, so a changed definition shows as a new line, not a jump.

## Each measure

See the page's tab for the full list. The ones most likely to mislead:

- **Coverage** is gamed if "used Tend" counts. It only counts accepted runs on items that were then closed, one count per item, with the redo rate shown beside it.
- **Accept rate** is inflated by rubber-stamping. Reviews accepted faster than anyone could read them are excluded, and an expert re-checks 5%.
- **Time back** is inflated by self-reported baselines. Baselines come from four weeks of timestamps per person before rollout, as medians with a range.
- **Outcomes** move for reasons that aren't Tend. They are reported against a team that starts later, with what else changed that month.
- **Active people** is a vanity metric if opening the app counts. Only results count.

## Pitfalls that cut across everything

| Pitfall | What it looks like | What we do |
|---|---|---|
| Goodhart | Coverage rises while redo rises too | Pair every rate with its quality check (redo, undo, expert re-check) |
| Small numbers | 2 of 3 shown as 67% | Counts beside percentages; nothing under 5 people |
| Seasonality | Month-end and holidays swing weekly numbers | Mark those weeks; compare to workload; monthly workflows measured monthly |
| Surveillance | People avoid Tend or perform for it | Team totals only for leads; groups under 5 merged; not used in reviews |
| Invisible work | Work done outside connected systems | Coverage shown only where there's a task source; "No task source yet" instead of 0% |
| Definition drift | A metric quietly changes meaning | Versioned definitions; changes start a new line |

## For this demo

Everything on the Adoption page is made up, except the figures marked Live: runs, accepts, answers to "Did this run do what you needed?" (with the reasons given for Partly and No), chat answers and their cache hits, and every Lantern number. Those are counted from this demo's own event log as you use it. A run still waiting for its review, or stopped before a result, is left out of the accept rate (and out of "got the run through") until it's decided, and shown beside it as not finished. Answers a single skill gave in a chat (a match Tend made on its own, a statement matched by hand, a position file, a draft) aren't runs, so they have their own live figure: how many were accepted out of those accepted or marked Not right, with the ones marked not right and the ones still waiting for an answer beside it. Lantern opened by hand says what was on screen when it was opened (the statement's questions, a single skill's answer, a run's review, a stuck run, a corporate action notice, a chat with nothing running, or a workflow page), so the team sees where people reach for help without a run being stuck. Each how-to topic shows how often its answer helped (“Did this help?” on that topic's answers), so a topic that helps under half the time can be found and rewritten.
