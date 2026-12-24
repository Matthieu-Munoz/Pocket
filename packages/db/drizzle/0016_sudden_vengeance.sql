ALTER TABLE "devices" ADD COLUMN "key_verifier" "bytea";--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "home_key_verifier" "bytea";--> statement-breakpoint
ALTER TABLE "pockets" ADD COLUMN "key_verifier" "bytea";--> statement-breakpoint
ALTER TABLE "pockets" ADD COLUMN "pending_key_verifier" "bytea";--> statement-breakpoint
ALTER TABLE "pockets" ADD COLUMN "pending_key_device_id" uuid;--> statement-breakpoint
ALTER TABLE "sync_parts" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "pockets" ADD CONSTRAINT "pockets_pending_key_device_id_devices_id_fk" FOREIGN KEY ("pending_key_device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;