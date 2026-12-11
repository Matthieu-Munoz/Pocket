CREATE TYPE "public"."closed_month_edit_kind" AS ENUM('added', 'edited', 'movedOut', 'deleted', 'restored');--> statement-breakpoint
CREATE TABLE "check_ins" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"week" date NOT NULL,
	"done_at" timestamp with time zone NOT NULL,
	CONSTRAINT "check_ins_week_unique" UNIQUE("week")
);
--> statement-breakpoint
CREATE TABLE "closed_month_edits" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"month" text NOT NULL,
	"transaction_id" uuid,
	"kind" "closed_month_edit_kind" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "closed_month_edits" ADD CONSTRAINT "closed_month_edits_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "closed_month_edits_month_idx" ON "closed_month_edits" USING btree ("month");