import type { Db } from '@/db/client';
import type * as t from '@/db/schema';

export type FindingStatus = 'fine' | 'amber' | 'red' | 'escalate' | 'couldnt';
export type Finding = { check: string; name?: string; status: FindingStatus; note: string; line: number | null; quote: string | null; quoteOk?: boolean; editedTo?: FindingStatus; flag?: string };
export type Draft = { to: string; subject: string; body: string };

/** What the run carries from step to step (runs.state). */
export type RunState = {
  /** Inputs present, by input name. */
  inputs?: Record<string, boolean>;
  /** Inputs the person gave when asked (merged into inputs on the next gather). */
  provided?: Record<string, boolean>;
  missingOptional?: string[];
  missingRequired?: string[];
  findings?: Finding[];
  /** Skill that produced the findings, and its version. */
  findingsBy?: { skillId: string; version: number };
  draft?: Draft;
  answer?: string;
  amount?: number;
  /** Why the run stopped, when it isn't running. */
  needs?: { kind: 'inputs'; missing: string[]; rule?: string; why?: string } | { kind: 'skill'; position: number; step: string };
  waitingFor?: { position: number; kind: 'review' | 'ok'; step: string };
};

export type SkillOutput =
  | { kind: 'findings'; findings: Finding[]; version: number }
  | { kind: 'draft'; draft: Draft; version: number }
  | { kind: 'answer'; text: string; version: number };

export type Step = typeof t.workflowSteps.$inferSelect;
export type Run = typeof t.runs.$inferSelect;
export type Workflow = typeof t.workflows.$inferSelect;

export type RunContext = { db: Db; run: Run; workflow: Workflow; steps: Step[]; state: RunState };

export type RunnerDeps = {
  /** Which of the workflow's inputs are present for this run, by input name. */
  gather: (ctx: RunContext) => Promise<Record<string, boolean>>;
  /** Run one skill step (the skill executor). */
  runSkill: (ctx: RunContext, step: Step) => Promise<SkillOutput>;
  /** Yes or no for an "only when" the code doesn't know. Omitted: the step runs. */
  evaluateCondition?: (ctx: RunContext, whenText: string) => Promise<boolean>;
};

/** What the person decided at a gate, or gave when asked. */
export type Decision = {
  accept?: boolean;
  edits?: { check: string; to: FindingStatus; reason?: string }[];
  flags?: { check: string; reason: string }[];
  approvedDraft?: Draft;
  inputs?: Record<string, boolean>;
};

export type AdvanceResult = { status: 'running' | 'waiting' | 'needs_input' | 'done' | 'failed'; position: number; step?: string; replayed?: boolean };
