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

## Ideas

Each names its user problem. Pick from here on a feature run (focus J).

- Sarah: a "since yesterday" line on Home: breaks that cleared overnight, queries that got replies.
- Sarah: keyboard-only review (J/K between findings, A to accept, E to change status).
- Sarah: show the cut-off (10:00) on Today with time left, and sort what's due first.
- Alex: a weekly digest view of where people got stuck (from Lantern and feedback causes), team totals only.
- Adoption: definitions versioned on the page (a small "definition changed" marker on charts).
- Lantern: cluster unanswered how-to questions into candidate topics (rules in mock mode).
- Harness: a tool eval in mock mode: a set of questions and the tool each should call, run in unit tests.

## Entries

### Run 0, 29 Dec 2026, 23:10 IST (set-up, by hand)
- Focus: none (the loop was set up).
- State: all checks green on `main`; production deployed.
- Open, needs Manish: approval actions (consent framework), Arize credentials, `ANTHROPIC_API_KEY` as a GitHub secret for the live eval.
- Not tried yet: streaming and prompt caching against the live model (only mock).
- Next focus: A (Home and Today), then follow the rotation.
