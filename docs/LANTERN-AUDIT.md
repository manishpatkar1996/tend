# Lantern audit (29 Dec 2026)

Lantern is Tend's guide: it explains what happened, what to do and why when a run gets stuck, and answers "how do I…" questions about Tend. This audit walks it through the situations an analyst actually hits, notes what worked, what didn't, and what changed.

## Scenarios

| # | Situation | Before | Now |
|---|---|---|---|
| 1 | Halden statement, EUR statement not in yet (the story) | Worked: opens once, says what happened, offers a query, a 07:30 rule, Ask | Same, plus "Did this help?" and the resolution is counted when the run is accepted |
| 2 | A run stops because a *different* required input is missing (e.g. the ledger account) | **Wrong.** Still offered "Draft a query asking for the EUR statement" and quoted Halden's EUR history | Diagnosis read from the run: names the missing input; for the ledger it offers "Connect the fund ledger (read-only)" instead of a query |
| 3 | An input rule holds the run ("wait until 07:30") | **Generic.** Said a required input was missing | Quotes the rule and its reason, so it's clear Tend is waiting on purpose |
| 4 | "Ask Tend about this run" on a stuck run | **Scripted.** Always said "matched 11 of 12 checks" | Counts come from the run's own findings, and name what wasn't checked and why |
| 5 | "Add a rule" from a chat about another workflow | **Wrong workflow.** Always wrote to Daily cash breaks | Writes to the run's (or the chat's) workflow |
| 6 | "How do I add a rule?" | Worked, but the chat model *also* answered, so two answers appeared | Lantern answers; the model doesn't. One answer |
| 7 | "How do I undo a fix?", "Where can I see what Tend remembers?", "How do I connect the ledger?", "Can I share this skill?" | Fell through to a generic "Go to Home" panel | Nine topics: rules, undo, improving a skill, autonomy, memory, connections, sharing, creating a workflow, running work. Each links to where it lives |
| 8 | "How do I calculate an FX timing difference?" (a work question, not about Tend) | Lantern opened with the generic panel, and the model answered too | Not Lantern's job: only the chat model answers |
| 9 | Lantern didn't help | No way to say so; no signal for the team | "Not really" logs a gap with the topic and points to the message box |
| 10 | Opening Lantern by hand (button or ?) with nothing stuck | Worked: explains the run's state | Same |
| 11 | The next Halden run after Sarah added the 07:30 rule (30 Dec) | **Wrong.** Lantern offered "Add a rule: wait until 07:30", the rule already holding the run, and argued for adding it | Says Tend is waiting as the rule asks, offers "Change or turn off the rule" and the EUR query, and explains why the rule waits |
| 12 | Lantern on the workflow page with runs waiting for Sarah (30 Dec) | **Misleading.** "Something needs you here" pointed at last week's run that was already learned in v1.2, and ignored the runs waiting for her | Open problems first, then runs waiting for her with Open the chat; a learned fix reads "Nothing is stuck" |
| 13 | "How do I stop it waiting for the EUR statement?", "Where can I see the fixes?" (30 Dec) | **Wrong topic.** The first got "how to run work"; the second fell to the model | Rules (settings, no offer to add a rule) and fix history. A question about a statement itself goes to the model |
| 14 | Lantern opened by hand after Sarah accepted the review (30 Dec) | **Wrong.** "This run is waiting for your review" for any run not stuck or done, while the stage bar said Custodian query; a Lantern opened before Accept came back with the same old line | Reads the run each time: "You reviewed it. Next step: draft custodian queries. Nothing goes out without your OK."; matched, held by a rule, waiting for an input, failed and still working each have their own line |
| 15 | "How do I add a rule?" after the 07:30 rule is on (30 Dec) | **Repeats itself.** Offered "Add a rule: wait until 07:30" again | Says the rule is on, by name, and only links to settings. "Ask Tend about this run" no longer suggests adding it either |
| 16 | A how-to answer, then a question for the model (30 Dec) | The old how-to answer stayed open beside the new reply; the Lantern button then reopened that how-to | A question for the model closes an open how-to answer (a stuck Lantern stays). The button reopens the last Lantern about the run, and its dot shows while a stuck one is closed |
| 17 | On a phone (or any window under 1280 px), Sarah scrolls up through the review while Lantern is open (30 Dec) | **Hides itself.** Lantern sits at the end of the chat, out of sight; tapping the glowing Lantern button closed it unseen, and a Lantern it reopened stayed off screen | The button scrolls an open Lantern into view first and closes it only once it's in view; a Lantern it opens is scrolled to |
| 18 | By keyboard: Sarah presses the Lantern button, then Tab (30 Dec) | **Loses her place.** The button disabled itself while it worked, so focus fell to the page; Lantern never took focus, Escape didn't close it, and Close left focus nowhere | The button stays focusable; a Lantern she asks for takes focus; Close and Escape give it back to the button (chat and workflow page). A Lantern that opens by itself leaves focus alone |
| 19 | Lantern opened by hand on a run waiting for her, then left open while she accepts (30 Dec) | Only Ask and See the workflow; after Accept it still said "waiting for your review" until reopened | Its first button is the next step: Go to the review (focus on the first line to check), then Draft a custodian query once she's accepted. An open Lantern follows the run after Accept and the draft |
| 20 | Lantern on a workflow page whose step has no skill: Corporate action breaks before the fork, or a workflow made from a procedure (31 Dec) | **Dead end.** "Before the first run. Its first run stops at the end for your review", with Run it now; a run stops at the step with no skill and asks for one | Says which step has no skill and that a run would stop there; its first button is the flow's own: Fork a skill for this step (Create a skill for any other workflow) |
| 21 | Lantern opened in the Larch Mining chat before it's matched, and the chat after a fork made from New skill (Lantern's link on the workflow page, Workflows, Home) (31 Dec) | **Dead end.** The general panel ("Lantern explains what Tend is doing", Go to Home); after a fork elsewhere the chat card still said there's no skill and offered the fork again, and Today said "No skill for this yet" | Says why nothing matched and offers Fork a corporate action skill; once the skill exists (forked anywhere) it offers Match the corporate action, the card offers Match instead of Fork, Today says "Skill ready", and an open Lantern follows the fork and then the run |
| 22 | "How do I fix a wrong result?", "How do I share this skill?", "How do I add a rule?" in the corporate action chat after the fork, or in a Position breaks chat (31 Dec) | **Wrong skill.** Every answer linked to Match and explain cash breaks, the skill that was wrong for corporate actions; both workflows were offered the 07:30 statement rule they have no statement for; labels read "Open this workflow settings" | Names the chat's own skill and workflow ("See what Match corporate action breaks has learned", "Open Position breaks settings"); the 07:30 rule is offered only where an input arrives late (the EUR statement) |
| 23 | Lantern opened by hand beside a single skill's answer: a match Tend made on its own, a position file, Priya's question, a draft (1 Jan) | **General panel.** "Lantern explains what Tend is doing and where things live", with Go to Home, though most of Today is answered this way and the answer was waiting for her | Says what the answer is and which skill gave it, that it waits for her review (or, for a draft, that nothing was sent), with Go to the answer (focus on Accept), Ask and the skill's page; left open or reopened, it follows Accept, the next step's draft and Not right ("check the figures against the source", "don't send it as it is") |
| 24 | Lantern opened by hand on a statement's questions, before Match the statement (Monday 07:15, the story's first screen) (1 Jan) | **General panel.** "Lantern explains what Tend is doing and where things live", with Go to Home, while the statement sat read and checked, waiting for two answers | Says Tend read the statement and checked its inputs, that nothing is matched until she confirms the fund (if Tend doesn't know it) and the ledger account, and points at any other missing input; Go to the questions (focus on the first), Connect the fund ledger when it isn't, the workflow's inputs. Left open or reopened, it follows Match the statement to the review |

## How it's measured

| Measure | Event | Healthy |
|---|---|---|
| Opens by trigger (stuck, how-to, by hand) | `lantern_open` with `trigger`, `topic` | Stuck opens fall as rules and fixes land |
| Helped | `lantern_feedback` (`helpful` true or false) | Over 70% Yes; a topic under 50% gets rewritten |
| Acted on | `lantern_action` (`query`, `rule`, `ask`, `draft`, `fork`, `match`) | Most stuck opens lead to an action |
| Got the run through | `lantern_resolved` (a run Lantern opened for was accepted) | Rising share of stuck runs resolved the same day |
| Gaps | `lantern_feedback` false, and how-to questions that matched no topic (they go to the model) | Reviewed weekly by Core AI; recurring ones become topics |

The Adoption page shows these under Lantern.

## Still open

- How-to topics are rules in code. With real traffic, unmatched questions should be clustered weekly (Haiku) and the top ones written as topics, then checked against the "Did this help?" rate.
- The "why" line for late statements quotes sample history. Live, it should count arrival times from the inbox.
- Lantern sits inside the chat below 1280 px and is a fixed side panel from 1280 px. In the chat it can scroll out of sight; the Lantern button brings it back (scenario 17).
