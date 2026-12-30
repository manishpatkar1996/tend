# Roadmap: small rounds

Set up on 30 Dec 2026 when Manish asked the autopilot to work in back-to-back rounds while he's away. Each round is one small PR: audit the area as several users (Sarah, Mike, Alex; desktop and phone; dark and light; keyboard only), fix, run every check, merge when CI and Vercel are green, confirm production, and add an entry to `docs/AUDIT-LOG.md`.

Take the top unticked round. Every round names who it helps; anything that needs a product call goes under "Needs Manish" in `PROGRESS.md` instead. The rules in `docs/AUTOPILOT.md` and `CLAUDE.md` still apply.

| # | Round | Helps | Status |
|---|---|---|---|
| 1 | Keyboard focus: the chat's Lantern button keeps focus, Lantern takes it when asked for and gives it back on Close or Escape (chat and workflow page); Today's side sheet keeps Tab inside and gives focus back; the chat title is the page's main heading | Sarah (keyboard), adoption | Done (run 18, #63) |
| 2 | Keyboard: the review's status and flag menus (focus the first choice, arrow keys, Escape gives focus back); arrow keys on every tab row | Sarah (corrections by keyboard) | Done (run 19, #64) |
| 3 | Chat answers that make sense: no "Why is anything marked open?" after a run with nothing open; mock answers for the five questions that get the generic reply | Sarah; CI and local demos | Done (run 20, #65) |
| 4 | Lantern opened by hand on a run waiting for her offers the next step as a button (Open the review, Draft a custodian query) | Sarah, adoption | Done (run 21, #66) |
| 5 | Sarah on a phone: a shorter chat header (Lantern on the stages row); Home's work map says Tap and opens on Lanes; tab rows show there's more | Sarah (phone) | Done (run 22, #67) |
| 6 | Alex on a phone: Adoption's heatmaps readable at 390 px (labels thinned, last column shown) | Alex (phone) | Done (run 23, #68) |
| 7 | Many users at once: Sarah, Mike and Alex in parallel browsers; fix crossed state, errors or slow pages | Everyone | Done (run 24, #69) |
| 8 | Onboarding: step 4's time figures from each workflow's own numbers; added work capped at what the server keeps | Adoption (first two minutes) | Done (run 25, #70) |
| 9 | Feature: keyboard review (J and K between lines, A to accept, E to change a status) | Sarah (speed before cut-off) | Done (run 26, #71) |
| 10 | Feature: "Since yesterday" on Home from Tuesday: what cleared overnight, replies that came in | Sarah | Needs Manish: it adds new lines to the demo’s Home on Tuesday to Thursday and would repeat Today’s items (PROGRESS) |
| 11 | Tests: a routing check in mock mode (which questions open Lantern, which tool each calls) | Harness quality | Done (run 27, #72) |

Not on the roadmap (Manish's call, see `PROGRESS.md`): the sample team numbers, what Needs attention means, seed text after the fork, a live cut-off clock, approval actions.

## Batch 2 (added in run 28, after the first eleven)

| # | Round | Helps | Status |
|---|---|---|---|
| 12 | Keyboard: chat buttons that give way to their result or stay disabled once used (Match the statement, Keep this right, Lantern's steps, wrap-up choices, feedback) keep a keyboard user's place | Sarah (keyboard) | Done (run 28, #73) |
| 13 | Light theme over this session's changes (menus, Lantern's focus ring, the tab fade, the keyboard hint, the phone header), with axe in light | Sarah, Alex | Done (run 29, #74) |
| 14 | Sarah on a phone: the new-chat page's cards put their action in one place; Create a workflow's paste box uses the card's width | Sarah (phone) | Done (run 30, #75) |
| 15 | Thursday's "Correct a result and say why" lesson with no button when she never opened Halden | Adoption | Done (run 33, #77; it also scoped the workflow page's runs to the viewer) |
| 16 | Corporate action breaks says "0 of 1 this week" for monthly work: check the week figures against Home's | Sarah, Alex | Done (run 36, in #80 with run 35) |
| 17 | Many users again after today's changes: six browsers (two Sarah tabs, Mike, Alex, Sarah on a phone, Sarah by keyboard only) | Everyone | Done (run 34) |

