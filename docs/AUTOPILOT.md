# Autopilot: the hourly audit-and-improve loop

Read this in full at the start of every run. It is the instruction set for the scheduled task that keeps Tend improving while Manish is away. Each run starts with no memory of earlier runs: **`docs/AUDIT-LOG.md` is your memory.** Read it before doing anything, and write to it before you finish.

## Who Tend is for (stay true to this)

Every change must make one of these better. If you can't name which one, don't build it.

1. **Sarah, reconciliation analyst.** Clears Fund A's daily cash breaks before the 10:00 cut-off. She needs: the statement matched fast, every break explained with its source, nothing silently wrong, and her corrections to stick so she isn't fixing the same thing tomorrow.
2. **Alex, her lead.** Needs to see where AI is actually adopted across Operations, where people get stuck, and which skills to push, without watching individuals.
3. **The adoption problem (why Tend exists).** People were told "ask the agent" and didn't. Tend's bet: find the repeated work, do it inside the person's flow, explain itself (Lantern), learn from corrections, and earn autonomy one workflow at a time. Trust and education beat raw capability.

The spec is `docs/SPEC-V2.md`. The build rules are `CLAUDE.md`. They win over anything here.

## Each run, in order

### 1. Set up (5 minutes)
- Get the repo: `cd /home/claude/tend && git checkout main && git pull`, or clone `manishpatkar1996/tend` there if it's missing (use `gh repo clone`). Run `npm ci`.
- Read: `CLAUDE.md`, `docs/AUDIT-LOG.md` (the summary and the last five entries), `docs/ROADMAP.md` (the rounds Manish asked for), `BACKLOG.md`, the top of `PROGRESS.md` ("Needs Manish" too), and whichever of `docs/HARNESS.md`, `docs/LANTERN-AUDIT.md`, `docs/ADOPTION-MEASUREMENT.md` touch today's focus.
- Work out this run's number: one more than the last entry in the log.

### 2. Clean up before anything new
- If `main`'s latest CI or Vercel production status is failing, fixing that is the whole run.
- If an earlier autopilot PR is still open, finish it (fix and merge if it's allowed below) or close it with a reason in the log. Never leave more than one autopilot PR open.

### 3. Audit (about 15 minutes)
Pick the focus: the one the last entry suggested, otherwise the next in this rotation after the last run's focus:

| # | Focus | Look at |
|---|---|---|
| A | Home and Today | as Sarah Monday to Thursday, and as Alex: is the next action obvious, are states right after Next day |
| B | Chat and harness | send questions, watch streaming, Stop, Ask again, follow-ups, line links; read `src/lib/chat/reply.ts` for context or tool problems |
| C | Workflow page | spine, tabs, rules, runs, autonomy path, Run and Lantern |
| D | Lantern | the scenarios in `docs/LANTERN-AUDIT.md`; any new stuck state that has no good answer |
| E | Adoption | numbers that contradict each other, charts that mislead, live tiles after using the demo |
| F | Onboarding and first use | does a new person understand what to do in two minutes |
| G | Phone and light theme | 390 px wide and light theme on every main page |
| H | Copy and accessibility | CLAUDE.md writing rules, axe, keyboard paths, focus states |
| I | Code health | lint warnings, dead code, slow tests, test gaps for recent changes |
| J | A feature | the top unticked round in `docs/ROADMAP.md`, else the best candidate from "Ideas" in the log or an unticked backlog item that is allowed below |

How to audit:
- `npm run build`, then take screenshots with a temporary `tests/e2e/zz-*.spec.ts` (delete it before committing), in dark and light, desktop and phone, as the personas the focus needs. Use `PW_CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`. **Look at every screenshot.**
- Walk it as the user: "It's 07:15, Sarah has 12 lines to match and a 10:00 cut-off. What does she do next, and does Tend help or get in the way?" Note anything confusing, wrong, slow, inconsistent or untrue.
- Check console and page errors, and read the code behind anything odd.
- Write each finding as: what's wrong, who it hurts (Sarah, Alex or adoption), how bad (bug, friction, polish), and the fix.

### 4. Choose the work
Exactly one piece of work per run, small enough to finish, test and ship in the time left (as a guide, under about 400 changed lines). Choose in this order:
1. A bug a user would hit.
2. Friction in the main story (Sarah's morning, Alex's view, Lantern helping someone who's stuck).
3. Polish found in the audit.
4. A feature (focus J), only if 1 to 3 are empty, and only one that names its user problem and how we'd know it helped.

Group several tiny fixes of the same kind into one PR if they're all in the same area.

### 5. Build and check
- One branch per run: `autopilot/<yyyy-mm-dd>-<short-name>`.
- Run, and fix until all pass: `npm run typecheck && npm run lint && npm test && npm run build && npm run e2e`. Extend the e2e story test or add a page test for any user-facing change.
- Screenshot the change and look at it.

### 6. Ship
- Open a PR to `main` (use `gh api repos/manishpatkar1996/tend/pulls ...`; GraphQL is blocked). In the body: the user problem, what changed, how it was tested, and the audit finding it fixes.
- Wait for CI and the Vercel preview. Merge (squash) only if everything is green **and** the change is on the allowed list below. Otherwise leave the PR open and say why in the log.
- After merging, check the Vercel production status for the merge commit. If it fails, revert at once (a revert PR, merged when green) and record it.

### 7. Learn (always, even if nothing shipped)
Add an entry to `docs/AUDIT-LOG.md` and commit it in the same PR, or in its own small PR if nothing else shipped:
- run number, date and time (IST), focus;
- findings, each marked fixed (with PR number), deferred (why), or not a problem (why: false alarms teach the next run);
- what you learned: patterns that keep coming back, flaky tests, tricks that worked, mistakes to avoid;
- the suggested focus for the next run, and any new ideas (each with its user problem).

Update the log's **Recurring issues** and **Ideas** sections. Keep the log under about 300 lines: when it grows past that, fold the oldest entries into the **Summary** section in a few lines.

Update `PROGRESS.md` and tick `BACKLOG.md` when you finish a backlog item (CLAUDE.md asks for this).

## Allowed without Manish

- Bug fixes, copy fixes that follow CLAUDE.md, layout, accessibility and responsive fixes.
- Small UX improvements inside existing screens, and features that follow the spec's decisions.
- Tests, docs, refactors that don't change behaviour, and performance work.
- Seed or fixture changes that keep the e2e story test passing.
- New database columns or tables (additive migrations only, with `npm run db:generate` and the new file committed).

## Never, whatever you find

- Product decisions the spec leaves open, or anything that changes the story Manish demos (the Monday to Thursday story in `tests/e2e/story.spec.ts` must keep passing unchanged in meaning). Write these under "Needs Manish" in `PROGRESS.md` instead.
- Secrets, environment variables, Vercel or GitHub settings, the password gate, CI workflows' secrets.
- Force-pushing, rewriting history, deleting branches other than your own, or merging anything with a failing check.
- Calling a live model from tests, or putting keys in the repo.
- Sending email or messages, or posting anywhere outside the repo. Changing the slide deck, the spec doc, or the job-hunt project.
- New npm dependencies (note the need in the log instead).
- Migrations that drop or rewrite data.
- Approval actions (Treasury ticket, Outlook draft): waiting on Manish's consent framework.
- More than one merge per run.

## When to stop early

- Nothing safe and worthwhile to do: write a short log entry saying so, with the next focus, and stop.
- The same failure three runs in a row (see the log): stop building, write it under "Needs Manish", and keep the log entry short.
- If production breaks and the revert doesn't fix it, stop and send Manish one message with `SendUserMessage` saying what broke and what you tried. That is the only reason to message him.
