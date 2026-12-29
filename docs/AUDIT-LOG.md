# Audit log

The autopilot's memory (see `docs/AUTOPILOT.md`). Each hourly run reads the summary and the last five entries, then adds its own at the bottom.

## Summary

- Up to 29 Dec 2026 (built with Manish, PRs #1 to #44): M0 to M15 done; readable addresses; two-person switcher; run steps and Chase on Today; streamed chat with Stop and Ask again; harness caching and compaction (`docs/HARNESS.md`); Lantern audit and fixes (`docs/LANTERN-AUDIT.md`); Adoption rebuilt with live numbers and a measurement note; onboarding redesign; motion across the app.
- Tests at hand-over: 100 unit, 36 e2e (accessibility checks included).

## Recurring issues

- e2e: Next keeps the previous page mounted but hidden. Filter shared controls with `.filter({ visible: true })` and wait for the new page's heading.
- e2e: animated numbers render twice (visible copy plus a screen-reader copy), so `getByText` on a number needs `.first()`.
- Axe checks colour contrast mid-animation. Animate position, not opacity, on anything with text.
- Class names collide easily in the one big stylesheet (`.h3`, `.fname` were already taken). Prefix new classes by area.
- Duplicate answers: when Lantern answers a how-to, the chat model must not also answer.
- The night job archives every settled suggestion (`status: 'archived'`). Anything that counts accepted proposals must also count archived ones that were applied (`acceptedFixes` in `src/lib/stats.ts`), or numbers drop the next day.
- Chat follow-ups: suggestions must leave out questions already asked in the chat (`suggestionsFor` takes `asked`). Mock replies should answer every suggested question from the review, so e2e can follow a suggestion end to end.
- Copy that describes a future step ("your correction became a fix") must check the step has happened; the demo's Next day makes before and after easy to test.

## Ideas

Each names its user problem. Pick from here on a feature run (focus J).

- Sarah: a "since yesterday" line on Home: breaks that cleared overnight, queries that got replies.
- Sarah: keyboard-only review (J/K between findings, A to accept, E to change status).
- Sarah: show the cut-off (10:00) on Today with time left, and sort what's due first.
- Alex: a weekly digest view of where people got stuck (from Lantern and feedback causes), team totals only.
- Adoption: definitions versioned on the page (a small "definition changed" marker on charts).
- Lantern: cluster unanswered how-to questions into candidate topics (rules in mock mode).
- Harness: a tool eval in mock mode: a set of questions and the tool each should call, run in unit tests.
- Sarah: after a reply finishes, Enter pressed within about a second (while the saved answer replaces the streamed one) did nothing and left the text in the composer. Check whether `busy` blocks the send, and queue or allow it.
- Sarah: on Thursday the Next lesson (Turn spotted work into a workflow) has no button, because the Larch task it points at is done. Point it at the Corporate action breaks workflow or the spotted work instead.

## Entries

### Run 0, 29 Dec 2026, 23:10 IST (set-up, by hand)
- Focus: none (the loop was set up).
- State: all checks green on `main`; production deployed.
- Open, needs Manish: approval actions (consent framework), Arize credentials, `ANTHROPIC_API_KEY` as a GitHub secret for the live eval.
- Not tried yet: streaming and prompt caching against the live model (only mock).
- Next focus: A (Home and Today), then follow the rotation.

### Run 1, 30 Dec 2026, 05:40 IST
- Focus: A (Home and Today), Sarah Monday to Thursday and Alex, desktop and phone, dark.
- Fixed (PR #46):
  - Bug: on Thursday "fixes you taught Tend" fell back to 0 and Next lesson went back to "Accept your first improvement" (2 of 8), though Sarah accepted v1.5 on Wednesday. The night archives accepted suggestions and Home only counted `accepted`. Now `acceptedFixes` also counts archived ones whose result says Applied. Hurts Sarah (progress goes backwards) and adoption (the learning loop looks undone).
  - Bug: on Tuesday, right after her correction, Next lesson said "Your correction became a fix ... re-tested" with a See the fix button, but the fix only exists after the night. Now it says the fix is drafted overnight and shows tomorrow, with no button; the fixes tile says "Your correction becomes a fix overnight", then "A fix from your correction is ready".
  - Polish: "Above your usual 24 min" at exactly 24 min now reads "Same as your usual".
  - Polish: the header said "3 things today" while Today said "5 items". Today now reads "3 for you, 2 waiting on others".
  - Polish: the waiting $1M break showed "Fund ledger, fund ledger"; the source tag drops a place that repeats the app name.
- Not a problem: "Northbridge positions, follow-up 1/2" on Tuesday and Wednesday is seed story data (the position file carried over), and the Northbridge statement on Wednesday is the next day's statement.
- Deferred: Thursday's Next lesson has no button (added to Ideas). Alex's Home looked right (team totals only).
- Learned: a full Monday to Thursday walk in one temporary spec (about 40 s) with a 2600 px tall viewport catches day-to-day regressions that single-day page tests miss; full-page screenshots don't work because the page scrolls inside `.scrollarea`. The full e2e takes about 3 minutes, so run it with a 10 minute timeout.
- Next focus: B (Chat and harness).

### Run 2, 30 Dec 2026, 01:17 IST
- Focus: B (Chat and harness), as Sarah in a new chat and in the Monday Northbridge chat, then as Mike; desktop dark, phone light.
- Fixed (PR in this branch):
  - Friction: after Sarah asked "Why is anything marked open?", the follow-ups under the answer offered the same question again. Suggestions now leave out anything already asked in the chat and fall back to "Summarise where this stands". Hurts Sarah (looks like Tend isn't listening) and adoption.
  - Polish: "lines 4 and 7" in a reply was one link that opened line 4 only. Each number is now its own link (the live model cites lines this way).
  - Mock: the suggested questions ("What still needs my decision?", "Why is anything marked open?", "Who should I query about it?") got the generic "I can explain the checks" answer. Mock now answers them from the review, citing lines, so CI and local runs show a real answer and the e2e can follow a suggestion.
  - Tests: unit for `suggestionsFor`, the line links (`renderToStaticMarkup`) and the mock answers; e2e in `m10-chat` as Mike (ask, open line 8 from the answer, follow a suggestion, check it isn't offered again).
- Deferred: Enter right after a reply finishes was swallowed once in a quick script (added to Ideas; check it by hand next time, it may be the script typing faster than a person).
- Not a problem: in mock, "remember that I prefer short answers" echoes "I'll remember that I prefer short answers" and "forget that" deleted an unrelated local memory. Both are the local stand-in and mock model; production uses Mem0 and Sonnet. Production is `LLM_MODE=live` (PROGRESS, health check), so mock replies only matter for CI and local demos.
- Learned: reply text fades in, so screenshots taken right after `.a.live` disappears can look empty; wait about 1.5 s. Page tests that chat as Mike save local memories from every question of 12+ characters; keep their words away from the ones `m7-tools` searches ("Northbridge", "statement", "sends") so its mock "forget" still deletes the right memory. Get the time with `TZ=Asia/Kolkata date` (run 1's time looks off).
- Next focus: C (Workflow page).
