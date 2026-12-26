ALTER TABLE "demo_state" ADD COLUMN "auto_run_asked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "twins" ADD COLUMN "toolkit" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "twins" SET "toolkit" = '["nda","reply","summarize","email"]'::jsonb WHERE "persona_id" = 'sarah';--> statement-breakpoint
UPDATE "twins" SET "toolkit" = '["nda","reply","markup","email"]'::jsonb WHERE "persona_id" = 'mike';--> statement-breakpoint
UPDATE "twins" SET "toolkit" = '["weekly","summarize","notes","email"]'::jsonb WHERE "persona_id" = 'alex';
