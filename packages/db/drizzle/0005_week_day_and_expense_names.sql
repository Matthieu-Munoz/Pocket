ALTER TABLE "lines" ADD COLUMN "week_day" integer;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "emoji" text;--> statement-breakpoint
ALTER TABLE "lines" ADD CONSTRAINT "lines_week_day_check" CHECK ("lines"."week_day" between 1 and 7);