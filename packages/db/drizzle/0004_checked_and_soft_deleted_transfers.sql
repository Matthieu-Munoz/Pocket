ALTER TABLE "accounts" ADD COLUMN "checked_on" date;--> statement-breakpoint
ALTER TABLE "pending_transfers" ADD COLUMN "deleted_at" timestamp with time zone;