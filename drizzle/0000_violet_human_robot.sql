CREATE TABLE "chat_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"chat_id" text NOT NULL,
	"persona_id" text NOT NULL,
	"kind" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chats" (
	"id" text PRIMARY KEY NOT NULL,
	"persona_id" text NOT NULL,
	"title" text NOT NULL,
	"workflow_id" text,
	"skill_id" text,
	"document_id" text,
	"run_id" integer,
	"day" integer,
	"fresh" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "demo_state" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"day" integer DEFAULT 0 NOT NULL,
	"auto_run" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"file_name" text NOT NULL,
	"who" text NOT NULL,
	"vendor_kind" text,
	"po" text,
	"title" text NOT NULL,
	"lines" jsonb NOT NULL,
	"checks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"couldnt" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" serial PRIMARY KEY NOT NULL,
	"run_id" integer,
	"type" text NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "findings" (
	"id" serial PRIMARY KEY NOT NULL,
	"run_id" integer NOT NULL,
	"check_id" text NOT NULL,
	"name" text NOT NULL,
	"status" text NOT NULL,
	"note" text NOT NULL,
	"line" integer,
	"quote" text,
	"quote_ok" boolean,
	"edited_to" text,
	"flag" text
);
--> statement-breakpoint
CREATE TABLE "keepers" (
	"id" serial PRIMARY KEY NOT NULL,
	"skill_id" text NOT NULL,
	"run_id" integer,
	"document_id" text,
	"label" text NOT NULL,
	"expected" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"expert" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nights" (
	"id" serial PRIMARY KEY NOT NULL,
	"day" integer NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "personas" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"first" text NOT NULL,
	"role" text NOT NULL,
	"initials" text NOT NULL,
	"team" text DEFAULT 'Operations' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "proposals" (
	"id" text PRIMARY KEY NOT NULL,
	"persona_id" text NOT NULL,
	"workflow_id" text,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"detail" text,
	"tag" text,
	"apply_key" text,
	"diff" jsonb,
	"replay" jsonb,
	"status" text DEFAULT 'open' NOT NULL,
	"result" text,
	"day" integer DEFAULT 0 NOT NULL,
	"night_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"vendor" text NOT NULL,
	"description" text NOT NULL,
	"remaining" integer,
	"after_hours_preapproved" boolean DEFAULT false NOT NULL,
	"cost_center" text
);
--> statement-breakpoint
CREATE TABLE "run_steps" (
	"id" serial PRIMARY KEY NOT NULL,
	"run_id" integer NOT NULL,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"output" jsonb,
	"tokens_in" integer,
	"tokens_out" integer,
	"cost" real,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"workflow_id" text,
	"skill_id" text,
	"task_id" text,
	"persona_id" text NOT NULL,
	"document_id" text,
	"title" text NOT NULL,
	"status" text NOT NULL,
	"step_index" integer DEFAULT 0 NOT NULL,
	"state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"auto" boolean DEFAULT false NOT NULL,
	"day" integer,
	"when_label" text,
	"outcome" text,
	"summary" jsonb,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "signals" (
	"id" serial PRIMARY KEY NOT NULL,
	"run_id" integer,
	"persona_id" text NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"bucket" text,
	"scrubbed" text,
	"night_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skill_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"skill_id" text NOT NULL,
	"version" integer NOT NULL,
	"body" text,
	"change" text NOT NULL,
	"source" text NOT NULL,
	"check_result" text,
	"status" text DEFAULT 'live' NOT NULL,
	"when_label" text,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"team" text NOT NULL,
	"cleared_for" text NOT NULL,
	"not_for" text,
	"inputs" text,
	"outcome_metric" text,
	"approval_required" boolean DEFAULT false NOT NULL,
	"live_version" integer DEFAULT 1 NOT NULL,
	"stats" jsonb NOT NULL,
	"is_new" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "started_tasks" (
	"task_id" text NOT NULL,
	"persona_id" text NOT NULL,
	CONSTRAINT "started_tasks_task_id_persona_id_pk" PRIMARY KEY("task_id","persona_id")
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" text NOT NULL,
	"persona_id" text NOT NULL,
	"day" integer NOT NULL,
	"grp" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"meta" text,
	"source_app" text,
	"source_where" text,
	"workflow_id" text,
	"skill_id" text,
	"document_id" text,
	"canned" text,
	"action" text,
	"coach" text,
	"result" text,
	"go" text,
	"chat" text,
	"cond" text,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "tasks_id_persona_id_day_pk" PRIMARY KEY("id","persona_id","day")
);
--> statement-breakpoint
CREATE TABLE "twin_facts" (
	"id" serial PRIMARY KEY NOT NULL,
	"persona_id" text NOT NULL,
	"section" text NOT NULL,
	"skill_id" text,
	"text" text NOT NULL,
	"source" text NOT NULL,
	"when_label" text,
	"status" text DEFAULT 'ok' NOT NULL,
	"used_count" integer,
	"conflict" text,
	"expires_label" text
);
--> statement-breakpoint
CREATE TABLE "twins" (
	"persona_id" text PRIMARY KEY NOT NULL,
	"access" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"onboarded" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vendors" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"bank_last4" text,
	"approved" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_prefs" (
	"id" serial PRIMARY KEY NOT NULL,
	"workflow_id" text NOT NULL,
	"persona_id" text NOT NULL,
	"text" text NOT NULL,
	"source" text NOT NULL,
	"when_label" text
);
--> statement-breakpoint
CREATE TABLE "workflow_steps" (
	"id" serial PRIMARY KEY NOT NULL,
	"workflow_id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"skill_id" text,
	"description" text,
	"when_text" text,
	"produces" text,
	"gate" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflows" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"per_week" integer DEFAULT 0 NOT NULL,
	"per_label" text,
	"is_new" boolean DEFAULT false NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"inputs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"output" text,
	"time_with" text,
	"time_before" text,
	"coverage" jsonb,
	"auto_run" boolean DEFAULT false NOT NULL,
	"created_from" text
);
--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keepers" ADD CONSTRAINT "keepers_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_steps" ADD CONSTRAINT "run_steps_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_versions" ADD CONSTRAINT "skill_versions_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_persona_id_personas_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."personas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "twin_facts" ADD CONSTRAINT "twin_facts_persona_id_personas_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."personas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "twins" ADD CONSTRAINT "twins_persona_id_personas_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."personas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_prefs" ADD CONSTRAINT "workflow_prefs_workflow_id_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."workflows"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_prefs" ADD CONSTRAINT "workflow_prefs_persona_id_personas_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."personas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_steps" ADD CONSTRAINT "workflow_steps_workflow_id_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."workflows"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_owner_id_personas_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."personas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "run_step_uq" ON "run_steps" USING btree ("run_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "skill_version_uq" ON "skill_versions" USING btree ("skill_id","version");