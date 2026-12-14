ALTER TABLE "devices" ADD COLUMN "pulled_seq" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "stopped_at" timestamp with time zone;