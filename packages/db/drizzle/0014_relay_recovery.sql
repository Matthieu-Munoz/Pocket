CREATE TABLE "sync_parts" (
	"device_id" uuid NOT NULL,
	"pocket_id" uuid NOT NULL,
	"upload" text NOT NULL,
	"part" integer NOT NULL,
	"blob" "bytea" NOT NULL,
	CONSTRAINT "sync_parts_device_id_part_pk" PRIMARY KEY("device_id","part")
);
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "pull_receipt" uuid;--> statement-breakpoint
ALTER TABLE "sync_parts" ADD CONSTRAINT "sync_parts_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_parts" ADD CONSTRAINT "sync_parts_pocket_id_pockets_id_fk" FOREIGN KEY ("pocket_id") REFERENCES "public"."pockets"("id") ON DELETE cascade ON UPDATE no action;