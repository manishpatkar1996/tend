# Tend v2: your work, seen and getting better

Draft for discussion, Dec 27, 2026. Nothing here is built yet.

## 1. What changes

Today Tend is five places that each hold part of the idea: Home, Workflows, a workflow page, Your twin, and an onboarding wizard. Things to improve, suggested skills and spotted work are scattered across them, and the learning happens behind a Run overnight button. v2 puts **the work** at the centre. Tend watches the work a person does, groups it into pieces of recurring work (workflows), shows how often each happens and how much of it Tend does, and keeps getting better at each one, from the person and from their teammates.

**Decisions already made (27 Dec, Manish):**

- **Home becomes the living view of your work:** what you do and how often, how much of it AI does, what’s on today, and how well it’s going (time saved, trust, edits). It can ask you to set up work it has spotted.
- **Workflows keeps its name** and becomes the place to configure each piece of work. Tend creates workflows from what it has seen; creating one by hand is the exception.
- **The workflow page is rebuilt:** simple at first glance, the whole flow in detail one click away, every input rule editable, detailed runs, and room for scheduling, sharing and improving.
- **Your twin goes.** What remains is **Access**: connections (tools and connectors), permissions, and activity, with a short “what Tend knows” list.
- **Two personas:** Sarah (does the work) and Alex (Core AI PM, sees adoption). Mike goes.
- **No Run overnight button.** Learning runs on its own; the product shows what it learned. (The demo still needs a way to move to the next day, see section 15.)
- **Onboarding tells a story:** your work has a pattern, and Tend can help you do it a little better each day.

**Second round (27 Dec, Manish):**

- **Sarah is a reconciliation analyst.** Diana’s example was a reconciliation agent people got stuck with, so Sarah’s work, workflows and skills are reconciliation: daily cash and position breaks, broker queries, escalations to Treasury. All data stays made up.
- **Dark first,** with a light theme too.
- **Next day** in the demo bar moves the clock. Learning shows up inside each workflow, never behind a button.
- **Privacy:** nobody sees a workflow or skill until its owner shares or publishes it. Even then, never their preferences or memories.
- **Counts before outcomes:** Home starts with activity and quality numbers; time saved waits for measured data.
- **Three new parts:** the Guide (help that reads the run when someone is stuck), feedback on every run, and one next lesson at a time (the adoption engine).

**Third round (27 Dec, Manish):**

- **Home is for adoption:** numbers that move as use grows (minutes with Tend, workflows in use, fixes taught, a private percentile). Accuracy measures move to each workflow.
- **The adoption engine** gets prominence: one next lesson at a time, built on Octalysis, with lessons done as a metric.
- **Today does the work in place:** every row has an action that runs from Home.
- **Today and the adoption engine lead** after the first week; the map leads while Tend is still learning.
- **The work map has to earn its place:** where AI isn’t used yet, adding work, opening workflows, in three views (Lanes, Constellation, Week).
- **A workflow is one skill,** created from an SOP when there is one, starting with one checkpoint at the end.
- **The flow is the spine** of the workflow page, and accepted improvements land in it visibly.
- **Prepare ahead:** Tend can run work it has identified before she asks, up to the checkpoint, never sending or sharing. A setting.
- **Teams come later** (section 17).

## 2. Who uses it, and when

| Person | What they want from Tend | The question they come with |
| --- | --- | --- |
| **Sarah Chen**, reconciliation analyst in Operations | Get the repeated work off her plate without losing control of it | “What’s on today, what can Tend take, is it getting it right?” |
| **Alex Morgan**, Core AI PM | See which work across Operations is covered, where trust is low, what to build next | “Where is AI actually helping, and where should we invest?” |

**The moments that matter, in the order Sarah meets them:**

1. **First day:** she connects her email and tools and sees her own work laid out for the first time (onboarding).
2. **Every morning:** she opens Home and sees today’s work, what Tend already prepared, and how the week is going.
3. **When work arrives:** the morning’s custodian statements land; Tend has the breaks matched and explained before she opens them, or they’re waiting on Home.
4. **When something is off:** a check was wrong or slow. She opens that workflow, sees the run, corrects it, and sees the fix come back as an improvement.
5. **When new work shows up:** Tend notices she keeps doing something by hand and offers a workflow for it, already drafted and tried on her past examples.
6. **When she wants to let go:** a workflow has earned trust, and she lets it run on its own.

**Principles:**

- **The work is the unit.** Everything hangs off a workflow: runs, skills, rules, preferences, improvements, metrics. No orphan cards.
- **Show what you saw, then ask.** Every suggestion carries its evidence (“seen in 3 emails this month”). Tend never asks Sarah to do setup it could draft itself.
- **Calm by default, loud when it matters.** Navigation and chrome recede; only things that need her get colour and position. (Linear’s 2026 refresh puts it as not competing for attention you haven’t earned.)
- **Every number opens to the runs behind it.** Time saved, trust and edits are clickable down to the run and the step.
- **Personal and shared stay visibly different.** A preference changes it for her. A skill change affects everyone, so it needs a re-test and an Accept.
- **Autonomy is earned per workflow,** not switched on globally, and can be taken back in one click.
- **Never send, approve or pay.** Unchanged from v1.

## 3. Information architecture

*Diagram: Three places, and every one leads to a workflow (v2 navigation · Home, Workflows, Access, with chat everywhere)*

Sarah and Alex see the same three; Alex sees them across the team.\
Home · Today’s work, prepared · Map of all your work · Time saved, trust, edits · What Tend learned and spotted\
Workflows · All work, by cadence and stage · A workflow: overview, flow, · runs, improve, settings · Skills library\
Access · Connections: tools and apps · Permissions: read, draft, never · What Tend knows · Activity\
Every tile and number on Home opens its workflow. Every permission in Access is set per workflow.

The sidebar holds three places plus chat: **Home**, **Workflows**, **Access**, then New chat and recent chats. A command bar (⌘K) works from anywhere: ask, run a workflow, jump to a workflow or a run. The demo bar (persona switch, demo day, Reset) stays at the foot of the sidebar and is clearly marked as part of the demo, not the product.

**Chat** stays as it is today (the review, wrap-up and draft cards), with one change: every card names its workflow and run and links to them, so anything done in chat lands in that workflow’s history.

**The words people see, and what each means:**

| Word | Means | Example |
| --- | --- | --- |
| **Workflow** | A piece of recurring work, written as one skill: what starts it, what it needs, its steps and rules, where you check it, how often it happens | Daily cash breaks: every business day, starts when the custodian statements arrive |
| **Skill** | Does one step of a workflow; has versions; shared across people | Match and explain cash breaks v1.5 |
| **Run** | One time a workflow happened, start to finish, with every step | Fund A cash, Tuesday 06:40 |
| **Rule** | A plain-English check on an input or a condition on a step, editable | “Every account in the fund’s list must be on the statement” |
| **Preference** | How *you* like it done; changes it for you only | “Keep custodian queries under 120 words” |
| **Improvement** | A change to a skill or the workflow that affects everyone using it; re-tested, then accepted | “Before calling a break timing, check for an FX fee booked the same day” |
| **Saved answers** | Past runs a person approved; every change is re-tested against them (today’s “keepers”) | Monday’s Fund A breaks, as Sarah accepted them |
| **Stage** | How far along a workflow is: Spotted (Tend saw it), Draft (drafted, not on), With you (runs, you review), On its own (runs when work arrives, still never sends, approves or pays) | Position breaks: With you |

**What moves where:**

| Today | In v2 |
| --- | --- |
| Your twin › What it knows | Access › What Tend knows (facts and memories, short) |
| Your twin › Preferences in your workflows | Each workflow › Improve › Your preferences |
| Your twin › Access, Activity | Access › Connections, Permissions, Activity |
| Things to improve (Home) | Each workflow › Improve; Home shows a count and the latest few |
| Suggested skills tab, “Work Tend spotted” banner | Spotted workflows, shown on the Home map and at the top of Workflows |
| Run overnight button | Gone. Home shows “What Tend learned” with a time stamp |
| Adoption page (Alex) | Alex’s Home is the team view; drill-downs open workflows |
| Mike | Gone; his runs become team data behind Alex’s view |

## 4. Home

**Job:** in ten seconds Sarah knows what’s on today and can act on it, sees that she’s getting better at working with Tend, and learns one new thing. Home is where adoption happens: every block either gets work done or moves her one step further.

*Diagram: Home, everyday layout: today and the next lesson first, then progress and your work (Home wireframe, everyday layout · Today, next lesson, progress, the work map)*

**Two layouts, one page.** In her **first week**, while Tend is still learning her work, the work map leads: it’s the “this is your work” moment from onboarding, still filling in. From the second week, **Today and the adoption engine move to the top** and the map moves below. The demo shows both: Monday in the first-week layout, Tuesday onward in the everyday layout drawn above.

**a. Header.** Greeting and one generated sentence: “4 things today. Tend prepared 3 of them before you got in. Next lesson: accept your first improvement.”

**b. Today: what it shows, and how it works.**

- Every work item due today, from every workflow, ordered by what needs her first. Each row shows the item (“Fund A cash: 12 breaks, 1 open”), its workflow, what Tend already did (“Prepared at 06:40”), and **one primary action on the row**.
- **Actions run in place.** Review opens the run in a side sheet over Home: findings, sources, Accept or change, without leaving the page. Run now starts the workflow and the row shows its progress. Copy draft puts a prepared reply on the clipboard for Teams or Outlook (Tend never sends). Draft follow-up writes a chaser to a counterparty. Every row also has Snooze and Not mine.
- **States:** Ready (prepared, waiting for her review), Needs you (Tend can’t start without her), Prepared (drafts for her to send), Running, Waiting (on someone else), Handled (ran on its own, collapsed to a count).
- **Keyboard:** J and K move, Enter opens, A accepts in the side sheet.
- Items that belong to no workflow still show, marked “not a workflow yet”. After the third of a kind, the adoption engine offers to make one.

**c. Next lesson (the adoption engine).** Always exactly one lesson, with why it helps and one button, top right beside Today. Its progress (“5 of 8”) is one of her metrics. Section 11.

**d. What Tend learned.** A short, time-stamped feed: improvements ready, work spotted, preferences to confirm, changes that went live. Each opens the workflow with the change highlighted in its flow.

**e. Your progress.** Four numbers that move with adoption, private to her: minutes with Tend today (against her usual), workflows used this week, fixes she taught Tend, and where she stands in Operations (shown only in the top half). Definitions in section 12.

**f. Your work: the work cloud.** Tend’s picture of Sarah’s work, and the part of Home that shows what Tend understands. Each piece of work is a bubble, and the cloud arranges itself so similar work sits close together. It earns its place three ways: it shows where AI isn’t used yet, it shows where a skill already exists (hers or the team’s) that she could use, and it opens any workflow. + Add work covers anything Tend missed.

| What you see | What it means | Why it helps |
| --- | --- | --- |
| **Bubble size** | Effort: hours a month the work takes her | Big work looks big |
| **Segments around the edge** | Complexity: how many steps it has | A 2-step job and a 9-step job look different at a glance |
| **Rhythm ticks** (and pulse speed when animated) | How often it happens: daily work pulses quickly, monthly work slowly | Cadence without reading a label |
| **Fill level** | Share of the work Tend did, rising like liquid | Where AI is and isn’t used yet |
| **Outline** | Solid: she has a skill. Solid with a small team badge: a teammate’s shared skill she could reuse. Dashed: no skill yet, or work Tend only spotted | What to try next is visible in the shape |
| **Distance** | How alike two pieces of work are: shared sources, counterparties, skills or steps. Clusters get a quiet label (Cash, Positions, Month-end) | One improvement often helps the whole cluster |

Hover a bubble for its card: what it is, how often, the share Tend did, the skill behind it, and one insight (“A teammate’s Corporate action breaks skill fits this”). Click to open the workflow, or the draft for spotted work. **Lanes** (by cadence) and **Week** (her week with Tend’s share filled in) remain as alternative views.

**Motion** (still when reduced motion is on): on first load the bubbles condense out of a faint scatter into their clusters, like a cloud forming; fill levels rise to their value; daily work pulses faster than monthly work; when Tend learns something, that bubble brightens once. Hover lifts a bubble. Nothing moves while idle beyond the slow pulse.

**Other designs considered:** a treemap (shows size, loses similarity and rhythm); a radial clock of cadence (shows rhythm, hides effort); the constellation of iteration 3 (lines between nodes get busy past ten pieces of work). The cloud keeps size, rhythm, coverage and similarity in one picture.

**States:** first visit (the map fills in as Tend reads: “Reading your last 30 days: 18 of 30”); nothing due (Today shows the next expected work: “Broker commission statements usually arrive on the 3rd”); something broken (one banner with the fix). Home updates live.

**Alex’s Home** has the same blocks at team scope. Today becomes Where to act (stuck causes, spotted work with the most demand, skills worth featuring); progress becomes team adoption (active people, minutes, workflows in use, lessons completed); the map shows team workflows with how many people use each. Never anyone’s preferences or memories.

## 5. Workflows

### The list

**Job:** see every piece of recurring work in one place and configure any of it. Home is for doing; Workflows is for setting up and tuning.

- **Top:** spotted work Tend hasn’t set up yet, as cards with evidence and one button: Review the draft. Hidden when there’s none.
- **The list,** grouped by the same lanes as Home (Daily, Weekly, Monthly, Now and then). One row per workflow: name and what starts it; how often (“25 a week”); stage; share done with Tend (the ring); trust; time saved per month; last run; shared or private. Sort and filter by any column.
- **Tabs:** Workflows | Skills. Skills is the library: each skill, its live version, which workflows use it, and who else on the team uses it.
- **New workflow** (top right) opens creation (section 6), starting from what Tend saw, or from a sentence.

### The workflow page

**Job:** answer “is this working?” at a glance, and let Sarah see and change any part of it without losing sight of the flow.

**Layout: the flow is the spine.** The flow sits on the left and stays put as she moves around the page; only the right pane changes. The work itself stays in view while she reads runs, accepts improvements or edits a step.

| Option | What it is | Verdict |
| --- | --- | --- |
| A. One long page | Today’s page: everything at once | Too much at once |
| B. Canvas first | A node editor as the page | Built for builders; hides whether it’s working |
| C. Tabs, Flow as one of them | Overview first, Flow one click away | Simple, but the flow disappears while she reads runs or improvements |
| **D. Flow spine, tabs on the right** | Flow always on the left; Overview, Runs, Improve, Settings and step details on the right | **Chosen.** The flow stays in view, and every change shows up where it lives |

*Diagram: The flow stays on the left; accepted changes land in it, marked new (workflow page wireframe · the flow spine with Improve open on the right)*

Wireframe, Wednesday. Sarah has the Improve tab open on the right.\
Daily cash breaks · Every business day, when custodian statements arrive. v1.5 · Autonomy path · Review at end · Exceptions only · On its own · Run now\
Starts when · Northbridge and Halden statements arrive · Inputs (4) · Statements, cash ledger, FX rates, SSI list · Match and explain · Pairs every line; explains each break · New in v1.5: FX fee check · Draft custodian queries · Only for breaks it can’t explain · Route SSI changes to Treasury · New in v1.5. A handoff; nothing is paid · You review everything · The one checkpoint, at the end, for now · The flow never leaves the page. Accepted · changes slide in and stay marked for 7 days.\
Overview · Runs · Improve · Settings · For everyone · Accepted Wednesday, v1.5 · Check for an FX fee before calling · a break timing. From your Tuesday fix · Matches all 12 saved answers · See it · Accepted Wednesday, v1.5 · New step: route settlement instruction · changes to Treasury · For you · Keep custodian queries under 120 words · History · v1.5 Wed: FX fee check, Treasury step · v1.4 Mon: first saved answers · Undo v1.5

**Header:** name, how often and what starts it, version, the autonomy path, Run now.

**The spine (left):** Starts when → Inputs → steps → the checkpoint. Each node shows who does it (Tend or you) and a status dot from recent runs. Click a node and its details open on the right: an input with where it comes from and its rules; a step with what it does and its conditions; the checkpoint with what she reviews.

**Start simple: one checkpoint, at the end.** A new workflow has Tend doing every step and Sarah reviewing once, at the end. That’s the default and the demo. As trust grows, the checkpoint moves: review only the exceptions, then let it run on its own. The **autonomy path** in the header shows the three stops and where this workflow is. This is how the deck tells the end-to-end story: the simplest version first, the same workflow automated further over time.

**Right pane tabs:**

- **Overview:** health (runs this month as dots, share Tend did, minutes she spends per run against before, asks and stuck), needs attention (at most three), latest runs.
- **Runs:** a table with filters; a run opens as a timeline, and the spine highlights the node it stopped at.
- **Improve:** For everyone (changes to the workflow’s skill, with evidence and the re-test result), For you (preferences), History (every version, with Undo).
- **Settings:** triggers; schedule (later); **Prepare ahead** (on or off: Tend runs this workflow as soon as the work appears, up to the checkpoint); autonomy path; notifications; sharing (later).

**Accepted improvements land in the spine.** The changed node animates: a new rule chip or a new step slides into place, marked “New in v1.5” for seven days, and the Improve card links to it. Undo takes it out the same way. Sarah never has to hunt for where a change went.

**Rules on inputs:** plain-English checks Tend runs before the work (“Opening balance equals yesterday’s close”), each switchable. + Add a rule takes a sentence and shows which past runs it would have caught. Suggested rules come from runs that stopped for the same reason twice (“Tuesday’s EUR statement came at 07:30, after the run. Add: wait until 07:30 for every account?”).

**Who a change affects:** on her own workflow, changes apply to her next run, with Undo. Changes to a workflow she has shared become improvements her teammates accept (later, section 17).

## 6. Creating a workflow

**Job:** turning repeated work into a workflow should take about a minute and no setup knowledge. Tend does the drafting; Sarah does the judging.

*Diagram: A workflow starts tested: Tend drafts it and tries it on your past work first (creating a workflow · 4 steps, tested before it goes live)*

Tend sees it · The same kind of work, · 3 times this month, · in email or chat\
Tend drafts it · Trigger, inputs, steps · and rules. Reuses the · skills it already has\
Tries it on the past · Runs on those 3 · examples. You fix · or approve each one\
You turn it on · Approved ones become · saved answers. New · work shows on Home\
About a minute of Sarah’s time. Nothing runs on new work until she turns it on.

**Where it starts (most common first):**

1. **Tend spotted it.** A dashed tile on the Home map or a card on Workflows, with evidence: “Seen 3 times this month in your email: settlement instruction changes from brokers.” Button: Review the draft.
2. **A teammate has one.** “Priya has shared a Corporate action breaks workflow with Operations. Use it?” Sarah gets its steps, rules and skills, and starts with her own preferences.
3. **From a chat.** After Sarah handles something by hand in chat, Tend offers: “Make this a workflow?”, drafted from what just happened.
4. **From a sentence.** New workflow › “When a broker sends new settlement instructions, check them against our list and send them to Treasury.” Tend drafts from that and asks for one or two past examples.

**A workflow is one skill.** Under the hood, a workflow is a single skill: its SKILL.md is the procedure, written as ordered steps; inputs and rules are its front matter; the checkpoint is a marked step. One thing to version, test and improve. (Today’s demo uses two or three skills per workflow; v2 folds them into one. Reusable sub-skills can come later.)

**From the team’s procedure document.** Operations teams already have SOPs. Sarah uploads one (PDF or Word) and Tend breaks it into the trigger, inputs, rules and ordered steps, with the checkpoint at the end. Anything the SOP leaves vague becomes a question in the draft (“Your SOP says large breaks go to the manager. Above what amount?”). Then the same step: try it on past examples.

**The draft** opens as the workflow page in a draft state, with a banner (“Draft. Try it before you turn it on.”). It shows:

- a name and the cadence Tend saw (“About 3 a month”)
- **Starts when**, with the email rule or connector event it inferred
- **inputs** with suggested rules
- **steps**: existing skills where they fit, a new skill drafted where none does (its SKILL.md written from the examples), and “You” steps for anything Tend shouldn’t or can’t do (approve, pay, send)
- the **examples** it learned from, linked

**Try it on the past.** One button runs the draft on the examples Tend saw. The results appear side by side with what Sarah actually did at the time. For each one she approves, fixes, or marks “not a good example”. Approved results become the workflow’s first **saved answers**, so every later change is re-tested against them from day one. If the draft gets most of them wrong, Tend says so plainly and suggests what’s missing (an input it couldn’t find, a rule it couldn’t infer).

**Turn it on.** Sarah picks how it starts (With you, the default) and whether to share it. New matching work now shows on Home with the workflow attached. Nothing runs on new work before this click.

**What Tend never does when creating:** turn a workflow on, add a step that sends, approves or pays, or connect a new tool without asking.

## 7. Access

**Job:** one place that answers “what can Tend see, what may it do, and what has it done?” It replaces Your twin. Four tabs:

| Tab | What it shows | What Sarah can do |
| --- | --- | --- |
| **Connections** | Each tool and app (Outlook, Teams, the custodian and prime broker portals, the general ledger, SharePoint): connected or not, what Tend reads there, which workflows use it, last sync | Connect, disconnect, limit to folders or inboxes |
| **Permissions** | What Tend may do, in three plain levels: **Read**, **Draft** (prepare for her to send or approve), **Never** (send, approve, pay: fixed and shown, not editable). Then each workflow with its stage (With you / On its own) | Change a workflow’s stage here or on the workflow; see why one isn’t allowed to run on its own yet |
| **What Tend knows** | A short list: the facts she gave it (“Fund A’s cash accounts are at Northbridge Custody”) and what it remembers from chats (Mem0) | Delete any line; “Remember that…” in chat adds one |
| **Activity** | Everything Tend did, newest first: read, checked, drafted, learned, with links to the run or chat | Filter by workflow or kind; undo where an action can be undone |

The twin’s promise stays, in one line at the top of Access: *Only you can give Tend work. Colleagues can use workflows you share, never your preferences or what Tend knows about you.*

## 8. Onboarding: tell the story first

**What’s wrong today:** four setup steps that ask Sarah to configure things before she knows why. It never says what Tend *is*. v2 tells one story in four beats, using her own data: **your work has a pattern → Tend can do part of it → try it now → it gets better.** About three minutes; skip at any point and pick up later from Home.

| # | Screen | What Sarah sees | What she does |
| --- | --- | --- | --- |
| 0 | **The idea** | One line, large: “Most of your work has a pattern.” Under it: “Tend learns it from your email, chats and tools, does the parts it can, and gets better every time you correct it.” Behind the text, scattered dots (emails, messages, records) drift and slowly settle into rows | Show me my work |
| 1 | **Connect** | Outlook, Teams, the custodian portal and the ledger, each with what Tend will read (the last 30 days, these folders), and what it never does (send, approve, pay). Read-only to start | Pick sources, then Read my last 30 days |
| 2 | **Your work has a shape** | The reveal. A live counter (“214 emails, 61 chats, 20 days of statements”) while the dots cluster into tiles, and the tiles drop into lanes: Daily, Weekly, Monthly, Now and then. Then: “You do 8 kinds of work again and again.” Each tile shows how often and roughly how long it takes | Mark each one Mine, Not mine, or Someone else’s |
| 3 | **Tend can do part of it** | The three with the most time and the best fit, each showing what Tend would do and what stays with her (“Tend matches the cash and explains each break. You review, and decide what to chase”) | Pick one to try |
| 4 | **Try it now** | This morning’s Fund A cash breaks run live in a compact chat: inputs, the check, her review | Accept. Tend says: “That’s your first saved answer. Every change to this skill will be tested against it.” |
| 5 | **It gets better** | Her own example, animated: a correction becomes an improvement, is re-tested on saved answers, and waits for her Accept. Preferences change it for her only. Autonomy is earned per workflow | Go to Home: the map she just built animates into place |

Counts on these screens are examples; the demo seeds them.

**Why this order:** the reveal (screen 2) is the moment people remember, because it’s about *them*: their own work laid out for the first time. Trying one comes before any settings, so the first thing she configures is something she’s already seen work.

**Alex’s onboarding** is one screen: the team map for Operations, with “41 of 63 people use Tend; 6 workflows run on their own; corporate action breaks are the biggest gap.” Then Home.

## 9. When someone gets stuck: Lantern (the Guide)

**The problem.** When Millennium launched its reconciliation agent, people asked how to use it and were told to ask the agent. That sends a stuck person to a blank chat box, which is exactly what we’re solving (adoption problems 2 to 5 in the first tab). Help has to come to them, in place, already knowing what happened.

*Diagram: The Guide reads the run and says what happened, what to do, and why (run page wireframe · the Guide panel and the feedback bar)*

Wireframe. A run page on Wednesday morning, with the feedback bar under the steps.\
Fund A cash, Wednesday 06:40 · Daily cash breaks. Stopped at Inputs, waiting for you.\
Starts when · Northbridge statement arrived 06:12 · Inputs · EUR account missing; USD and GBP found · Match and explain · Waiting for inputs · You review · Not started\
Did this run help? · Yes · Partly · No · Wrong answer · Missed something · Missing data · Didn’t understand · Too slow\
One question per run. The answer is stored with the trace.\
Guide · for this run · What happened · Today’s Northbridge statement has no · EUR account, so matching stopped. · What to do · Draft a query to Northbridge · or Run without EUR · Why it might be wrong · EUR often arrives later, near 07:30. · A rule could wait for it. Suggested · on the workflow’s Flow tab. · Learn more · Video: late statements, 2 minutes · Doc: inputs and rules · Ask about this run · Opens chat with this run attached.

**What it is.** A panel on the right of any workflow, run or chat page. Closed by default; it opens by itself (once per run, never while she’s typing) when Tend sees a reason, and otherwise shows a small dot. For the run in front of her it always answers four things:

1. **What happened**, in one sentence from the run’s trace: “Today’s Northbridge statement has no EUR account, so matching stopped.”
2. **What to do**, as one button that does it: Draft a query to Northbridge, Run without EUR, Reconnect the custodian portal.
3. **Why it might be wrong**, the checks a colleague would suggest: missing context (an input or a rule), the wrong skill for this item, an out-of-date rule, or a slow step.
4. **Learn more**: a short video or doc page picked for this cause (the skill’s “good at, not for” card, a 2-minute clip on late statements), and **Ask about this run**, which opens chat with the run already attached, so the question lands in context.

**When it opens:** a run stopped or failed; the first run of any workflow; two or more edits on one run; the same item re-run; a review left open for ten minutes; a “how do I” question in chat; a missing connection. Otherwise it stays quiet.

**How it works, and what it costs.** Code detects the triggers from the run and its events, with no model call. Only when one fires does Tend make one small Haiku call over the trace to name the cause and write the panel. Answers are cached by cause, so the same late-statement problem isn’t paid for twice. The cause is stored with the run: it feeds the learning and Alex’s “where people get stuck” view. Target: under one Guide call per ten runs, with the cost per helpful answer shown to Alex.

**Proactive, not pushy.** If a review sits untouched for ten minutes, the Guide offers once: “Stuck on something? Ask about this run.” It never interrupts typing and never asks twice about the same run.

**What could go wrong with the Guide, and the guardrails:**

| Risk | Guardrail |
| --- | --- |
| Noise: it opens too often and gets closed on sight | Strict triggers, once per run, a dot instead of opening when the signal is weak; Alex sees open and dismiss rates |
| A wrong diagnosis loses trust faster than no help | Say how sure it is; show the trace lines it used; “Not right?” sends a correction that becomes a cause label |
| The cost of a second model call | Code detects triggers; Haiku only when one fires; answers cached by cause; a monthly budget per team |
| Waiting for it | What happened (from code) shows at once; the diagnosis fills in when ready |
| Privacy of what’s in the trace | It reads only the run in front of her; nothing goes to memory; links never carry run data |
| Overlap with chat | One door: Ask about this run opens chat with the run attached; the Guide doesn’t answer free-form questions itself |
| Stale videos and docs | Every link has an owner and a review date; old links drop out |
| People leaning on it instead of learning | It always says what Tend checked and which step to take; repeated causes become rules, so the same problem stops recurring |

**A name for it.** Your Harry Potter instinct is about help that appears where it’s needed: Dumbledore’s promise that help comes to those at Hogwarts who ask for it, or the Room of Requirement, which appears only to someone in real need. Those names belong to someone else, so take the idea, not the name. Options: **Lantern** (lights the next step), **Wayfinder**, **Beacon**, or plainly **Help**. I’d pick Lantern.

## 10. Feedback on every run

**Two kinds, both stored with the run’s trace:**

- **Asked, one tap.** When a run Sarah touched finishes, a slim bar asks “Did this run help?” with Yes, Partly, No. Partly or No shows reasons: Wrong answer, Missed something, Missing data or access, Didn’t understand, Too slow, or one line of her own. One question per run, never more.
- **Seen, no tap.** Status changes, flags, rewritten drafts, re-runs, abandoned reviews, time to accept, and whether a Guide answer was used.

**Where it goes.** Each piece of feedback gets a cause, using the four reasons a first try fails from the leadership deck (context, skill, instructions, time) plus access. Each cause has a home:

| Cause | Goes to | Example |
| --- | --- | --- |
| Missing context | A suggested input or rule on the workflow | “Wait until 07:30 for every account” |
| Wrong skill | A better match next time; Alex sees the mismatch | A position break run through the cash skill |
| Instructions | An improvement to the skill, re-tested on saved answers | “Check for an FX fee before calling a break timing” |
| Time | The slow step, shown on the workflow’s Overview | Matching took 4 minutes on a 900-line statement |
| Access | Access › Connections, with the request ready | Connect the prime broker portal |
| Didn’t understand | The Guide’s content for that cause | A clip on what “explained” means |

**Closing the loop.** When a fix ships, the person who flagged it is told, in What Tend learned and on the run: “You marked Tuesday’s Fund A break as wrong. v1.5 fixes it; here’s the re-run.”

**Measuring the help itself:** share of No answers that get a cause, days from flag to fix, and whether people who used a Guide answer finished the run.

## 11. The adoption engine

**What it is.** The part of Tend that drives adoption, one step at a time. It always holds exactly **one next lesson** for each person: a small thing to try, check or teach, picked from their own work, with why it matters and one button. It sits prominently on Home beside Today (“Next lesson”), and in the Guide when it fits. Lessons done is one of the person’s own metrics.

**Five kinds of lesson:**

| Kind | Example | What it builds |
| --- | --- | --- |
| Try | “Use @ to run Match and explain on the open break” | Discovery |
| Deepen | “Open the sources on one finding before you accept” | Checking, trust |
| Teach | “Change a result and say why”; “Accept your first improvement” | Ownership; the learning loop |
| Expand | “Tend tried yesterday’s SSI letter. Make it a workflow?” | Coverage |
| Let go | “Turn on Prepare ahead for Daily cash breaks” | Autonomy |

**The first eight lessons** (each unlocks the next; skipping is fine):

| # | Lesson | Kind | Offered when |
| --- | --- | --- | --- |
| 1 | Ask Tend about a break in chat | Try | First day |
| 2 | Use @ to run a skill on one item | Try | She asked something a skill answers |
| 3 | Open a finding’s sources before accepting | Deepen | Her first review |
| 4 | Correct a result and say why | Teach | After three runs accepted without edits |
| 5 | Accept your first improvement | Teach | An improvement from her correction is ready |
| 6 | Make a workflow from work Tend spotted | Expand | Tend spotted it three times and tried it once |
| 7 | Turn on Prepare ahead | Let go | A workflow has 10 runs accepted as is |
| 8 | Let one workflow run on its own | Let go | A workflow meets the bar |

After eight, lessons keep coming from her work (a new skill for something she does, a rule her teammates use), less often.

**How it picks the next lesson:** eligible (its signal fired), valuable (her most time-consuming work first), ready (she has done the lesson before it), fresh (not dismissed in the last week). One at a time, never during a review, and quiet on busy days.

**Built on Octalysis.** Yu-kai Chou’s framework has eight core drives. The top three (“white hat”) make people feel capable and keep them coming back; the bottom three (“black hat”) create urgency, which works fast but wears people out; Ownership and Social sit in between. His advice: black hat lightly to spark action, white hat to keep it. Every drive, mapped:

| # | Drive | Hat | In Tend | Kept healthy by |
| --- | --- | --- | --- | --- |
| 1 | Epic meaning | White | “Your fix now helps 3 colleagues who use this skill”; the team’s coverage | Real counts, never invented impact |
| 2 | Accomplishment | White | Lessons done; levels (Getting started, Everyday, Teacher, Builder); rings filling | Levels reward depth, not clicks |
| 3 | Creativity and feedback | White | Writing rules and workflows, tried at once on her past runs | Instant, honest results |
| 4 | Ownership | Middle | Her workflows, skills, saved answers and fixes, shown as hers | Nothing taken away when she pauses |
| 5 | Social | Middle | A private percentile in Operations; shared workflows and reuse (later) | Private, shown only in the top half, can be turned off |
| 6 | Scarcity | Black, lightly | “New this week: a skill for corporate action breaks” | No countdowns, no expiring rewards |
| 7 | Curiosity | Black, lightly | “Tend tried yesterday’s SSI letter. See what it would do” | Only from her own work, at most once a day |
| 8 | Loss and avoidance | Not used | No breakable streaks, no “falling behind” warnings | — |

**Prepare ahead.** The strongest lesson is seeing Tend do the work before she asks. With Prepare ahead on (per workflow, or as a one-off trial on spotted work), Tend runs the work as soon as it appears, up to the checkpoint: matching, explaining, drafting, analysing. It never sends, shares, approves or pays. Off by default; offered as lesson 7; set in the workflow’s Settings and in Access › Permissions.

**For Alex:** lessons completed at each step (where people stop), time from lesson offered to done, and which lessons lead to lasting use.

## 12. Metrics that show adoption

**What Sarah sees has to move, and show her she’s improving.** Accuracy measures (accepted as is, edits per run) matter, but they judge a workflow, so they live on each workflow. On Home they’d read as a grade. Home shows how her use of Tend is growing.

**On Sarah’s Home, private to her:**

| Metric | Definition | Why it moves |
| --- | --- | --- |
| **Minutes with Tend** | Active minutes today against her own daily average; this week against last | Rises with use; shows the habit forming |
| **Active days** | Days this month she used Tend (12 of 15) | Counts up; never a streak that breaks |
| **Workflows in use** | Her workflows run at least once this week (4 of 8) | Grows as she brings more work in |
| **Work Tend did** | Steps Tend completed for her this week (48) | A plain count of what she didn’t have to do |
| **Fixes taught** | Her corrections that became accepted improvements | Rewards teaching, the loop that improves Tend |
| **Skills made** | Workflows and skills she created | Rewards building |
| **Lessons done** | Adoption engine lessons completed (5 of 8), and her level | The path forward |
| **Where she stands** | “More active than 75% of Operations this week”, only in the top half, can be turned off | A light social nudge |

Home shows four at a time: minutes with Tend, workflows in use, fixes taught, and where she stands. The rest are one click away.

**Should the percentile be private? Yes, by default.** A public ranking turns into competition and quiet shame for the bottom half, and it invites gaming (minutes are easy to inflate). The social drive still works privately: being told you’re in the top quarter feels good without anyone else seeing it. So: only Sarah sees her own percentile; it appears only when she’s in the top half; below that she sees her own trend instead (“up 20% on last week”); she can turn it off. Alex sees the team’s distribution and totals, never a named ranking. Sharing her own milestones with the team can come with teams (section 17).

**On each workflow** (judging the workflow): runs, share Tend did, accepted as is, edits per run, asks and stuck, feedback, minutes she spends per run against before Tend.

**For Alex** (team adoption): active people and average daily minutes, workflows in use per person, skills created, improved and reused, lessons completed by step, where people get stuck (Guide causes), feedback by cause, days from flag to fix.

**Outcomes, later:** time saved (from measured minutes over several weeks), breaks aged over three days, coverage of recurring work. Each appears only once there’s enough measured data, labelled with how it was measured.

**How trust decides autonomy.** A workflow is offered **On its own** after 95% or more of its last 20 runs were accepted as is and no missed issues in 14 days. A flagged missed issue pauses it automatically and says why. (Both thresholds are our starting point and should be tuned.)

**Why these.** Published agentic-UX guidance measures trust the same way: how often plans are accepted without edits, how often people override, and how often actions are undone; it treats asking for help on a minority of tasks as healthy rather than a failure. Our trust, edits and undo rate are those measures applied per workflow.

## 13. Does v2 solve the 13 adoption problems?

The first tab listed 13 reasons people stall with an agent. Where each lands in v2:

| # | Stage | Problem | Where v2 answers it | Signal |
| --- | --- | --- | --- | --- |
| 1 | Aware | Doesn’t see that it applies to their work | Onboarding reveal of her own work; spotted work on the map | First run within 14 days |
| 2 | Understand | A chat box hides what it’s good at | Workflows and skills on the map; “good at, not for” cards in @ and the Guide | Skill-led vs free-form starts |
| 3 | First try | Blank page | Today hands her the item with its workflow attached; adoption engine lessons 1 and 2 | Time to first result |
| 4 | First try | Missing context | Input rules stop and ask; the Guide names what’s missing; suggested rules | Runs stopped for inputs, then finished |
| 5 | First try | Wrong skill | The workflow picks the skill; the Guide flags a mismatch | Re-runs with another skill |
| 6 | First result | Can’t verify the answer | Every finding quotes its line; the run timeline shows sources | Time from result to decision |
| 7 | First result | Feedback gets lost | One-tap feedback and edits, stored with the trace, labelled by cause | Feedback per run, by cause |
| 8 | First result | Fixes are slow or invisible | Improvements re-tested and accepted; the person who flagged it is told | Days from flag to fix |
| 9 | Habit | No cue in the routine | Home’s Today and digest each morning; the next lesson | Active days per week |
| 10 | Habit | Value stays invisible | Minutes with Tend, workflows in use and fixes taught on Home now; time saved once measured | Week-4 return |
| 11 | Advocate | Wins stay private | Share and publish workflows; reuse counts | Skills reused by others |
| 12 | All stages | Can’t see where people drop off | Alex’s Home: stages, and stuck causes from the Guide | Every event above |
| 13 | Trust | Changes happen unchecked | Shared changes re-tested and accepted; Activity with undo | Approvals logged |

**Weakest spots:** 10 (value) until there’s measured time, and 1 (aware) for people who never open Tend. For them the plan is Alex’s team launch and, later, a weekly email digest.

## 14. Visual direction: a calm instrument

**What the research says** (what the best 2026 interfaces have in common, and what we take):

| Source | What they do | What Tend takes |
| --- | --- | --- |
| [Linear, March 2026 refresh](https://linear.app/now/behind-the-latest-design-refresh) | Navigation dimmed so content leads; fewer, smaller icons; softer borders. Two rules: don’t compete for attention you haven’t earned; structure should be felt, not seen | Quiet sidebar and chrome; colour only where Sarah must act; cards separated by space and tone, not heavy borders |
| [Vercel Geist](https://vercel.com/geist/introduction) | Swiss-precise sans and mono, a visible grid, high-contrast accessible colours | Geist Sans for UI, Geist Mono for every number, time and id; a strict grid so tiles and numbers align |
| [Apple Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/liquid-glass) | Translucent layers that float above content; hierarchy and legibility first | Glass only on floating layers: ⌘K, the side panel, hover cards. Never on content |
| [Raycast](https://raycast.com/blog/a-fresh-look-and-feel) | Fast, simple, delightful; everything from the keyboard | ⌘K for everything; J/K to move through lists, Enter to open, A to accept |
| [Agentic UX patterns](https://smashingmagazine.com/2026/02/designing-agentic-ai-practical-ux-patterns/) | Intent preview, an autonomy dial per task, short rationale, confidence, audit and undo, escalation | The stage control per workflow; a “why” on every finding and suggestion; Activity with undo; asks shown as healthy |
| [Task mining (UiPath)](https://docs.uipath.com/task-mining/automation-cloud/latest/user-guide/unassisted-task-mining) | Finds frequent, repetitive tasks from what people do in their apps | The idea behind spotted work, done from email, chats and records instead of screen recording |

**The direction: “a calm instrument”.** Tend should feel like a precise instrument that is always quietly working, not a dashboard shouting numbers.

- **Canvas:** near-black dark theme as the hero, with a true light theme. Neutral surfaces in three steps; no gradients on content.
- **One living colour:** a single signal accent (a brighter descendant of today’s moss green) means “Tend is doing this”. It fills the rings, marks work in progress, and pulses once when Tend learns something. Amber and red are reserved for needs-you and broken, always paired with a shape so colour is never the only signal.
- **The ring is the signature.** The share-done-with-Tend ring appears on the map, the list, the workflow header and each run. People learn one glyph and read it everywhere.
- **Type:** Geist Sans; Geist Mono for numbers so columns align and values tick smoothly; one large display size for the greeting and the onboarding line. The serif goes.
- **Motion with meaning only:** tiles settle into lanes (onboarding, first load), rings fill, numbers tick, a single pulse on “learned”. 200 ms standard; everything still when reduced motion is on.
- **Density:** Home is roomy; Workflows and Runs are dense like Linear lists.

**Decided (27 Dec):** dark first. The light theme ships too, tuned second.

## 15. The demo story, build order, open questions

**Sarah, reconciliation analyst for Fund A** (all made up: Northbridge Custody, Halden Prime, Ashby Lane Capital):

1. **Onboarding:** she connects, and the reveal finds 8 kinds of recurring work: daily cash breaks, position breaks, questions from the desk, the weekly aged-breaks review, broker commissions, the month-end cash tie-out, corporate action breaks, and one spotted (settlement instruction changes). She tries this morning’s Fund A cash breaks and accepts: her first saved answers.
2. **Monday:** Home says “Fund A cash: 12 breaks, 9 matched, 2 explained, 1 open.” She reviews and accepts. Her next lesson: ask Tend about the open break in chat.
3. **Tuesday:** two things go wrong. Tend called a $1,240 break “timing, will clear tomorrow”; Sarah knows it’s an FX fee Halden charged, changes it and says why. A wire uses new settlement instructions; she flags it. Feedback: Partly, wrong answer.
4. **Wednesday morning:** What Tend learned: an improvement to Match and explain cash breaks (check for an FX fee before calling a break timing), re-tested on saved answers, and a new step (settlement instruction changes go to Treasury). She accepts both on the workflow’s Improve tab; Tuesday re-runs, and she’s told her flag was fixed.
5. **Wednesday:** the EUR statement is missing. The run stops at Inputs and the Guide opens: what happened, Draft a query to Northbridge, why (EUR often arrives near 07:30), a short clip. The workflow suggests a rule: wait until 07:30 for every account.
6. **Wednesday:** corporate action breaks sit on her map with an empty ring: no skill. Tend drafts a workflow by forking the cash skill, tries it on two past cases, and she turns it on.
7. **Thursday:** Daily cash breaks has earned On its own; she switches it, and Home shows “Handled: 3”.
8. **Alex:** the team map for Operations; where people get stuck (late statements, missing access); corporate action breaks asked about by 3 people; he features the new skill for the reconciliation team.

**Moving days:** Next day in the demo bar, clearly part of the demo, runs the learning and moves the clock. In the product, learning runs on its own and shows inside each workflow.

**Build order** (one milestone at a time, each shippable):

1. **Visual system, dark first:** tokens, Geist, the signal accent, the ring.
2. **Reconciliation data:** rewrite the demo’s seed for Sarah’s reconciliation work (statements, breaks, skills, saved answers) and remove Mike.
3. **IA and Home:** three places; Access; Home with counts, map, Today, What Tend learned, Try next; Next day.
4. **Workflow page:** tabs, Flow with the side panel, input rules, run timeline, Improve, Settings.
5. **Feedback and the Guide:** the feedback bar, cause labels, the Guide panel with its triggers and cached Haiku diagnosis.
6. **Creating a workflow:** spotted → draft → try on past examples → turn on.
7. **Onboarding story,** with the reveal.
8. **Nudges** (the adoption engine: lessons, progress, Prepare ahead) and Alex’s stuck and reuse views.

**New data underneath:** spotted work; input rules; workflow fields (stage, cadence, triggers); draft workflows and trial runs, kept apart from live ones; run feedback (answer, reasons, cause); Guide openings (trigger, cause, action taken, cost); nudges (step, offered, done, dismissed); sharing state on workflows and skills (private, shared with a team, published).

**Open questions for Manish:**

1. **Product name:** keep Tend? (section 16)
2. **The Guide’s name:** Lantern?
3. **The hero workflow:** daily cash breaks, with position breaks and desk questions around it?
4. **Where she stands:** show a private percentile at all, or only to Alex as a team view?
5. **Prepare ahead:** off until lesson 7, or on from the start for workflows made from spotted work?
6. **Feedback bar:** after every run she touched, or only runs she edited?

## 16. Names

**Why Tend.** You tend a garden: a little care every day, and it grows. The product watches the work and gets better through daily corrections; to tend also means to look after. It’s short, plain and not a buzzword. The risk is that it’s soft and says nothing about work or AI.

| Name | The idea | For | Against |
| --- | --- | --- | --- |
| **Tend** (current) | Daily care that makes things grow | Warm, plain, fits “gets better every day” | Soft, generic |
| **Cadence** | Work has a rhythm (the lanes) | Fits the map and the Week view | Used by many products |
| **Groove** | Getting into the groove: habit | Fits adoption | Casual for a hedge fund |
| **Patina** | Gets better with use | A lovely idea | Obscure |
| **Keel** | Keeps the work steady | Calm, short | Abstract |

**My view:** keep **Tend** for the product (daily improvement is the pitch), call the help panel **Lantern**, and call the motivation layer the **adoption engine** inside the team, with “Next lesson” as what people see. Check trademarks before anything public.

**Decided (27 Dec):** the product stays **Tend**; the Guide is called **Lantern** in the product.

## 17. Later: Tend for teams

Open for a later iteration, once the single-person version works. To answer then: sharing and publishing workflows and skills; reusing a teammate’s workflow with your own preferences; how improvements from several people combine on a shared skill, and who accepts them; team champions, and how Alex thanks them; team lessons in the adoption engine; and privacy (shared means steps, rules and skills, never preferences or memories).
