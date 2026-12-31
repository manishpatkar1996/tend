import { pgTable, text, integer, jsonb, timestamp, serial, boolean, primaryKey, uniqueIndex, real } from 'drizzle-orm/pg-core';

// People and their twins
export const personas = pgTable('personas', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  first: text('first').notNull(),
  role: text('role').notNull(),
  initials: text('initials').notNull(),
  team: text('team').notNull().default('Operations'),
});

export const twins = pgTable('twins', {
  personaId: text('persona_id').primaryKey().references(() => personas.id),
  access: jsonb('access').$type<Record<string, boolean>>().notNull().default({}),
  onboarded: boolean('onboarded').notNull().default(false),
  toolkit: jsonb('toolkit').$type<string[]>().notNull().default([]), // skill ids in this person's workflows
});

export const twinFacts = pgTable('twin_facts', {
  id: serial('id').primaryKey(),
  personaId: text('persona_id').notNull().references(() => personas.id),
  section: text('section').notNull(), // work | everywhere | right_now | skill
  skillId: text('skill_id'),
  text: text('text').notNull(),
  source: text('source').notNull(),
  when: text('when_label'),
  status: text('status').notNull().default('ok'), // ok | learned
  usedCount: integer('used_count'),
  conflict: text('conflict'),
  expiresLabel: text('expires_label'),
});

// Skills
export const skills = pgTable('skills', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  team: text('team').notNull(),
  clearedFor: text('cleared_for').notNull(),
  notFor: text('not_for'),
  inputs: text('inputs'),
  outcomeMetric: text('outcome_metric'),
  approvalRequired: boolean('approval_required').notNull().default(false),
  liveVersion: integer('live_version').notNull().default(1),
  stats: jsonb('stats').$type<{ uses: number; accept: number; pick: number; keepers: number; expert?: number; trend?: string }>().notNull(),
  isNew: boolean('is_new').notNull().default(false),
});

export const skillVersions = pgTable('skill_versions', {
  id: serial('id').primaryKey(),
  skillId: text('skill_id').notNull().references(() => skills.id),
  version: integer('version').notNull(),
  body: text('body'),
  change: text('change').notNull(),
  source: text('source').notNull(),
  check: text('check_result'),
  status: text('status').notNull().default('live'), // live | proposed | held | undone | superseded
  whenLabel: text('when_label'),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [uniqueIndex('skill_version_uq').on(t.skillId, t.version)]);

export const keepers = pgTable('keepers', {
  id: serial('id').primaryKey(),
  skillId: text('skill_id').notNull().references(() => skills.id),
  runId: integer('run_id'),
  documentId: text('document_id'),
  label: text('label').notNull(),
  expected: jsonb('expected').$type<{ check: string; status: string }[]>().notNull().default([]),
  pinned: boolean('pinned').notNull().default(false),
  expert: boolean('expert').notNull().default(false),
});

// Workflows
export type WfInput = { name: string; format: string; from: string; required: string };
export type WfSource = { app: string; where: string; what: string };
export const workflows = pgTable('workflows', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').references(() => personas.id),
  name: text('name').notNull(),
  description: text('description').notNull(),
  perWeek: integer('per_week').notNull().default(0),
  perLabel: text('per_label'),
  isNew: boolean('is_new').notNull().default(false),
  sources: jsonb('sources').$type<WfSource[]>().notNull().default([]),
  inputs: jsonb('inputs').$type<WfInput[]>().notNull().default([]),
  rules: jsonb('rules').$type<string[]>().notNull().default([]),
  output: text('output'),
  timeWith: text('time_with'),
  timeBefore: text('time_before'),
  coverage: jsonb('coverage').$type<[number, number] | null>(),
  autoRun: boolean('auto_run').notNull().default(false),
  createdFrom: text('created_from'),
  /** Plain-English checks on the inputs, run before the skill; each can be switched off (v2). */
  inputRules: jsonb('input_rules').$type<{ text: string; on: boolean; source: string }[]>().notNull().default([]),
  /** Prepare ahead: run up to the checkpoint as soon as the work appears (v2). */
  prepareAhead: boolean('prepare_ahead').notNull().default(false),
});

export const workflowSteps = pgTable('workflow_steps', {
  id: serial('id').primaryKey(),
  workflowId: text('workflow_id').notNull().references(() => workflows.id),
  position: integer('position').notNull(),
  name: text('name').notNull(),
  kind: text('kind').notNull(), // tend | skill | you | gap
  skillId: text('skill_id'),
  description: text('description'),
  whenText: text('when_text'),
  produces: text('produces'),
  gate: boolean('gate').notNull().default(false),
});

export const workflowPrefs = pgTable('workflow_prefs', {
  id: serial('id').primaryKey(),
  workflowId: text('workflow_id').notNull().references(() => workflows.id),
  personaId: text('persona_id').notNull().references(() => personas.id),
  text: text('text').notNull(),
  source: text('source').notNull(),
  whenLabel: text('when_label'),
});

// Work items
export const documents = pgTable('documents', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(), // statement | corporate_action
  fileName: text('file_name').notNull(),
  who: text('who').notNull(),
  vendorKind: text('vendor_kind'),
  po: text('po'),
  title: text('title').notNull(),
  lines: jsonb('lines').$type<[number, string, string][]>().notNull(),
  checks: jsonb('checks').$type<[string, string, string, number | null, string, string | null][]>().notNull().default([]),
  couldnt: jsonb('couldnt').$type<string[]>().notNull().default([]),
  // Uploaded PDFs: whose upload it is (null for the sample documents), the file as base64, and its media type.
  personaId: text('persona_id'),
  fileData: text('file_data'),
  mediaType: text('media_type'),
});

export const tasks = pgTable('tasks', {
  id: text('id').notNull(),
  personaId: text('persona_id').notNull().references(() => personas.id),
  day: integer('day').notNull(),
  grp: text('grp').notNull(), // needs | ready | waiting
  type: text('type').notNull(),
  title: text('title').notNull(),
  meta: text('meta'),
  sourceApp: text('source_app'),
  sourceWhere: text('source_where'),
  workflowId: text('workflow_id'),
  skillId: text('skill_id'),
  documentId: text('document_id'),
  canned: text('canned'),
  action: text('action'),
  coach: text('coach'),
  result: text('result'),
  go: text('go'),
  chat: text('chat'),
  cond: text('cond'), // null | auto_run | not_auto_run | skill_v5
  position: integer('position').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.id, t.personaId, t.day] })]);

export const startedTasks = pgTable('started_tasks', {
  taskId: text('task_id').notNull(),
  personaId: text('persona_id').notNull(),
  state: text('state').notNull().default('started'), // started | later | not_mine
}, (t) => [primaryKey({ columns: [t.taskId, t.personaId] })]);

// Runs
export const runs = pgTable('runs', {
  id: serial('id').primaryKey(),
  workflowId: text('workflow_id'),
  skillId: text('skill_id'),
  taskId: text('task_id'),
  personaId: text('persona_id').notNull(),
  documentId: text('document_id'),
  title: text('title').notNull(),
  status: text('status').notNull(), // running | needs_input | waiting | done | failed
  stepIndex: integer('step_index').notNull().default(0),
  state: jsonb('state').$type<Record<string, unknown>>().notNull().default({}),
  auto: boolean('auto').notNull().default(false),
  day: integer('day'),
  whenLabel: text('when_label'),
  outcome: text('outcome'), // good | fixed | issue
  summary: jsonb('summary').$type<Record<string, unknown> | null>(),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  finishedAt: timestamp('finished_at'),
});

export const runSteps = pgTable('run_steps', {
  id: serial('id').primaryKey(),
  runId: integer('run_id').notNull().references(() => runs.id),
  position: integer('position').notNull(),
  kind: text('kind').notNull(),
  status: text('status').notNull(),
  output: jsonb('output'),
  tokensIn: integer('tokens_in'),
  tokensOut: integer('tokens_out'),
  cost: real('cost'),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  finishedAt: timestamp('finished_at'),
}, (t) => [uniqueIndex('run_step_uq').on(t.runId, t.position)]);

export const findings = pgTable('findings', {
  id: serial('id').primaryKey(),
  runId: integer('run_id').notNull().references(() => runs.id),
  check: text('check_id').notNull(),
  name: text('name').notNull(),
  status: text('status').notNull(), // fine | amber | red | escalate | couldnt
  note: text('note').notNull(),
  line: integer('line'),
  quote: text('quote'),
  quoteOk: boolean('quote_ok'),
  editedTo: text('edited_to'),
  flag: text('flag'),
});

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  chatId: text('chat_id').notNull(),
  personaId: text('persona_id').notNull(),
  kind: text('kind').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chats = pgTable('chats', {
  id: text('id').primaryKey(),
  personaId: text('persona_id').notNull(),
  title: text('title').notNull(),
  workflowId: text('workflow_id'),
  skillId: text('skill_id'),
  documentId: text('document_id'),
  runId: integer('run_id'),
  day: integer('day'),
  fresh: boolean('fresh').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Learning
export const signals = pgTable('signals', {
  id: serial('id').primaryKey(),
  runId: integer('run_id'),
  personaId: text('persona_id').notNull(),
  type: text('type').notNull(), // edit | flag | accept | pin | reject | draft_edit | not_right
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  bucket: text('bucket'),
  scrubbed: text('scrubbed'),
  nightId: integer('night_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const proposals = pgTable('proposals', {
  id: text('id').primaryKey(),
  personaId: text('persona_id').notNull(),
  workflowId: text('workflow_id'),
  kind: text('kind').notNull(), // skill_change | preference | input_change | add_step | access | new_workflow | info | ask | held | tip
  title: text('title').notNull(),
  detail: text('detail'),
  tag: text('tag'),
  apply: text('apply_key'),
  diff: jsonb('diff'),
  replay: jsonb('replay').$type<{ pass: number; total: number } | null>(),
  status: text('status').notNull().default('open'), // open | accepted | rejected | info
  result: text('result'),
  day: integer('day').notNull().default(0),
  nightId: integer('night_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const nights = pgTable('nights', {
  id: serial('id').primaryKey(),
  day: integer('day').notNull(),
  steps: jsonb('steps').$type<[string, string][]>().notNull().default([]),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  finishedAt: timestamp('finished_at'),
});

export const events = pgTable('events', {
  id: serial('id').primaryKey(),
  runId: integer('run_id'),
  type: text('type').notNull(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
  at: timestamp('at').defaultNow().notNull(),
});

export const demoState = pgTable('demo_state', {
  id: integer('id').primaryKey().default(1),
  day: integer('day').notNull().default(0),
  autoRun: boolean('auto_run').notNull().default(false),
  autoRunAsked: boolean('auto_run_asked').notNull().default(false), // Sarah answered "Not yet"
  picks: jsonb('picks').$type<Record<string, string>>().notNull().default({ Operations: 'markup', Legal: 'summarize', Compliance: 'preclear' }), // Core AI picks: team -> skill featured on Home
});

// Fixture connectors
export const purchaseOrders = pgTable('purchase_orders', {
  id: text('id').primaryKey(),
  vendor: text('vendor').notNull(),
  description: text('description').notNull(),
  remaining: integer('remaining'),
  afterHoursPreapproved: boolean('after_hours_preapproved').notNull().default(false),
  costCenter: text('cost_center'),
});

export const vendors = pgTable('vendors', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  bankLast4: text('bank_last4'),
  approved: boolean('approved').notNull().default(true),
});

/** Feedback on a run the person touched (v2): Yes, Partly or No, with reasons and the cause Tend labelled. */
export const runFeedback = pgTable('run_feedback', {
  id: serial('id').primaryKey(),
  runId: integer('run_id').references(() => runs.id),
  chatId: text('chat_id'),
  personaId: text('persona_id').notNull().references(() => personas.id),
  answer: text('answer').notNull(), // yes | partly | no
  reasons: jsonb('reasons').$type<string[]>().notNull().default([]),
  note: text('note'),
  cause: text('cause'), // wrong_answer | missing_input | slow | wrong_skill | other
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
