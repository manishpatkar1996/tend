# Tend demo video script

About 4 minutes. One take per scene works; cut between scenes. All data is made up.

## Before you record
- Open `https://tend-eta-six.vercel.app/reset` and sign in. The reset link puts the story back to Monday morning, signed in as Sarah, and lands on Home. `/reset?as=mike` or `/reset?as=alex` starts as someone else.
- Browser window 1440 × 900, zoom 100%, light mode. Hide bookmarks.
- Production runs the live model, so a check takes 20 to 40 seconds and wording can vary a little. Trim the waits in the edit. For a fully predictable take, record locally with `LLM_MODE=mock` (`npm run build && npm start`).
- Skip onboarding (the "Set up Tend for your work" card). It is shown at the end as an optional extra.

## Scene 1. Home, Monday (0:00 to 0:25)
**Screen:** Home as Sarah. Point at the task rows: source (Outlook, AP inbox), workflow chip, skill chip, the coach line.

**Voice:** "Sarah is an operations analyst. Every morning her invoices, statements and questions from colleagues land here, each one already matched to a workflow: the steps she does every time, and the skills that do them. Tend is a demo of workflows that get better every night."

## Scene 2. Run a workflow (0:25 to 1:10)
**Screen:** Brightline Consulting invoice > **Run workflow**. The chat opens with the progress stages along the top. The inputs card says Coupa isn't connected, so it asks for the PO. Click **Check the invoice**.

**Voice:** "Running the workflow checks the inputs first. Sarah's twin can't see Coupa, so Tend asks rather than guessing."

**Screen:** The review: 13 fine, 2 Amber. Click the quote on Payment terms; the invoice opens with line 9, "Net 15", highlighted. Close it.

**Voice:** "Every finding quotes the line it comes from, so she can check it in one click. The contract says Net 30; the invoice says Net 15."

**Screen:** **Accept**. "Nothing needed changing. Saved as a keeper." Then **Email the vendor**: the draft to Dana, marked "Not sent".

**Voice:** "Accepting saves this answer as a keeper, a known-good example. The follow-up email is drafted, never sent."

## Scene 3. The first night (1:10 to 1:25)
**Screen:** Sidebar > **Run overnight**. The overlay ticks through the steps. **Start Tuesday**. Home now says "Your Brightline check is now a keeper."

**Voice:** "Each night Tend reads the day's work. Nothing to fix tonight, so the accepted answer joins the keepers."

## Scene 4. A correction, Tuesday (1:25 to 2:05)
**Screen:** Halyard Facilities invoice > **Run workflow** > **Check the invoice**. In the review, open the status on the rate finding and change it to **Red**. Flag the bank details finding: **Should have escalated**. **Accept**. On the wrap-up, the rate edit shows as a skill gap: click **Just this once**.

**Voice:** "Here the skill got two things wrong. Sarah corrects the status where she sees it and flags the bank change it should have escalated. She doesn't write a rule. She just fixes this answer."

**Screen:** **Run overnight**. Pause on "Removed names and numbers" and "Checked against … past answers". **Start Wednesday**.

**Voice:** "Overnight, Tend turns those corrections into a draft change to the skill, strips out names and amounts, and replays the change against every keeper. It only suggests it if the old answers still come out right."

## Scene 5. Accept the fix, Wednesday (2:05 to 2:40)
**Screen:** Home > Things to improve: "Two fixes for Check a vendor invoice", tagged "Updates skill: Check a vendor invoice, to v1.5". **Accept**. It reads "Applied as v1.5. The Halyard invoice was re-run and the bank change went to Treasury." Click **See it**: the chat shows "Routed to Treasury".

**Voice:** "In the morning the fix is waiting. Nothing changes until she accepts. When she does, the new version re-runs yesterday's invoice, and the bank change now goes to Treasury, as it should have."

## Scene 6. New work, new skill (2:40 to 3:10)
**Screen:** Home > the Brightline credit note > **Run workflow**. "This is a credit note, not an invoice." Click **Fork Check a vendor invoice into a credit-note skill**, then **Check the credit note with it**. Accept the review: "Check a credit note needs 3 keepers before it counts as checked."

**Voice:** "When work doesn't fit, Tend says so instead of forcing it. Sarah forks the invoice skill into a credit-note skill in one click. It starts unproven and earns trust one accepted answer at a time."

## Scene 7. Auto-run, Thursday (3:10 to 3:30)
**Screen:** Home > "Run Check a vendor invoice automatically?" > **Turn on auto-run**. **Run overnight** > **Start Thursday**. "Auto-run checked 2 new invoices overnight." and the Ready for you group.

**Voice:** "Once a skill has a track record, Tend offers to run it as work arrives. Sarah still reviews every result and approves every payment."

## Scene 8. The view from Core AI (3:30 to 4:00)
**Screen:** Persona switcher > **Alex**. Adoption > Quality and learning: "What the skills learned", with v1.5 from Sarah's feedback, before and after accept rates, and Undo. Then People and opportunities > Core AI picks: set Operations to a skill. Switch back to **Sarah**: "Featured for Operations" on Home.

**Voice:** "Alex runs AI adoption. She sees every change the skills learned, where each came from, and can undo any of them. And she can put the right skill in front of a whole team. Workflows that get better every night, with a person accepting every change."

## Optional extras
- **Onboarding** (after a reset, before Monday's first run): Set up my workflows > Look through my last 30 days > That's my work > Set up my workflows.
- **Edit a workflow:** Workflows > Vendor invoices > Edit steps.
- **Create a skill:** Workflows > Skills library > Create a skill: fork one, describe it (Tend drafts the SKILL.md), or paste a SKILL.md.
- **Mike's Home** shows the overnight tip for him: attach the timesheet.

## After recording
Open `/reset` again so the next viewer starts on Monday.
