CREATE SCHEMA "wcm";
--> statement-breakpoint
CREATE TABLE "wcm"."upload_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"guest_id" uuid NOT NULL,
	"idempotency_key" varchar(128) NOT NULL,
	"payload_digest" varchar(64) NOT NULL,
	"consent_version" varchar(48) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "batch_idempotency" UNIQUE("event_id","guest_id","idempotency_key"),
	CONSTRAINT "batch_owner" UNIQUE("event_id","guest_id","id"),
	CONSTRAINT "batch_digest" CHECK ("wcm"."upload_batches"."payload_digest" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "wcm"."upload_batches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wcm"."event_capacities" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"max_bytes" bigint NOT NULL,
	"used_bytes" bigint DEFAULT 0 NOT NULL,
	"reserved_bytes" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "event_byte_capacity" CHECK ("wcm"."event_capacities"."max_bytes" BETWEEN 14680064 AND 1099511627776 AND "wcm"."event_capacities"."used_bytes" >= 0 AND "wcm"."event_capacities"."reserved_bytes" >= 0 AND "wcm"."event_capacities"."used_bytes" + "wcm"."event_capacities"."reserved_bytes" <= "wcm"."event_capacities"."max_bytes")
);
--> statement-breakpoint
ALTER TABLE "wcm"."event_capacities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wcm"."events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(80) NOT NULL,
	"public_id" varchar(48) NOT NULL,
	"title" varchar(160) NOT NULL,
	"upload_enabled" boolean DEFAULT false NOT NULL,
	"opens_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"max_photos" integer DEFAULT 7 NOT NULL,
	"issued_guests" integer DEFAULT 0 NOT NULL,
	"max_guests" integer DEFAULT 10000 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_slug_unique" UNIQUE("slug"),
	CONSTRAINT "events_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "event_slug" CHECK ("wcm"."events"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "event_public_id" CHECK ("wcm"."events"."public_id" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "event_window" CHECK ("wcm"."events"."closes_at" > "wcm"."events"."opens_at"),
	CONSTRAINT "event_seven_photos" CHECK ("wcm"."events"."max_photos" = 7),
	CONSTRAINT "event_guest_capacity" CHECK ("wcm"."events"."issued_guests" >= 0 AND "wcm"."events"."issued_guests" <= "wcm"."events"."max_guests" AND "wcm"."events"."max_guests" BETWEEN 1 AND 100000)
);
--> statement-breakpoint
ALTER TABLE "wcm"."events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wcm"."guests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guest_event_identity" UNIQUE("event_id","id")
);
--> statement-breakpoint
ALTER TABLE "wcm"."guests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wcm"."guest_quotas" (
	"event_id" uuid NOT NULL,
	"guest_id" uuid NOT NULL,
	"used_slots" integer DEFAULT 0 NOT NULL,
	"reserved_slots" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "guest_quotas_event_id_guest_id_pk" PRIMARY KEY("event_id","guest_id"),
	CONSTRAINT "guest_seven_slots" CHECK ("wcm"."guest_quotas"."used_slots" >= 0 AND "wcm"."guest_quotas"."reserved_slots" >= 0 AND "wcm"."guest_quotas"."used_slots" + "wcm"."guest_quotas"."reserved_slots" <= 7)
);
--> statement-breakpoint
ALTER TABLE "wcm"."guest_quotas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wcm"."rate_limits" (
	"scope" varchar(120) PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"hits" integer NOT NULL,
	CONSTRAINT "rate_positive" CHECK ("wcm"."rate_limits"."hits" > 0)
);
--> statement-breakpoint
ALTER TABLE "wcm"."rate_limits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wcm"."guest_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"guest_id" uuid NOT NULL,
	"token_digest" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guest_sessions_token_digest_unique" UNIQUE("token_digest"),
	CONSTRAINT "session_digest" CHECK ("wcm"."guest_sessions"."token_digest" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "session_lifetime" CHECK ("wcm"."guest_sessions"."expires_at" > "wcm"."guest_sessions"."created_at")
);
--> statement-breakpoint
ALTER TABLE "wcm"."guest_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wcm"."uploads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"guest_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"source" text NOT NULL,
	"name" varchar(255) NOT NULL,
	"mime_type" varchar(32) NOT NULL,
	"declared_bytes" integer NOT NULL,
	"charged_bytes" bigint DEFAULT 14680064 NOT NULL,
	"object_key" varchar(200) NOT NULL,
	"status" text DEFAULT 'reserved' NOT NULL,
	"quota_state" text DEFAULT 'reserved' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"normalized_bytes" integer,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uploads_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "batch_position" UNIQUE("batch_id","position"),
	CONSTRAINT "upload_position" CHECK ("wcm"."uploads"."position" BETWEEN 0 AND 6),
	CONSTRAINT "upload_source" CHECK ("wcm"."uploads"."source" IN ('photo', 'twibbon')),
	CONSTRAINT "upload_input" CHECK ("wcm"."uploads"."declared_bytes" BETWEEN 1 AND 10485760 AND "wcm"."uploads"."mime_type" IN ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "upload_charge" CHECK ("wcm"."uploads"."charged_bytes" = 14680064),
	CONSTRAINT "upload_expiry" CHECK ("wcm"."uploads"."expires_at" > "wcm"."uploads"."created_at"),
	CONSTRAINT "upload_state" CHECK (("wcm"."uploads"."status" = 'reserved' AND "wcm"."uploads"."quota_state" = 'reserved') OR ("wcm"."uploads"."status" = 'pending_review' AND "wcm"."uploads"."quota_state" = 'committed' AND "wcm"."uploads"."normalized_bytes" BETWEEN 1 AND 3145728 AND "wcm"."uploads"."width" BETWEEN 1 AND 2560 AND "wcm"."uploads"."height" BETWEEN 1 AND 2560 AND "wcm"."uploads"."normalized_bytes" IS NOT NULL AND "wcm"."uploads"."width" IS NOT NULL AND "wcm"."uploads"."height" IS NOT NULL) OR ("wcm"."uploads"."status" IN ('cancelled', 'expired') AND "wcm"."uploads"."quota_state" = 'released'))
);
--> statement-breakpoint
ALTER TABLE "wcm"."uploads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "wcm"."upload_batches" ADD CONSTRAINT "upload_batches_event_id_guest_id_guests_event_id_id_fk" FOREIGN KEY ("event_id","guest_id") REFERENCES "wcm"."guests"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wcm"."event_capacities" ADD CONSTRAINT "event_capacities_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "wcm"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wcm"."guests" ADD CONSTRAINT "guests_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "wcm"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wcm"."guest_quotas" ADD CONSTRAINT "guest_quotas_event_id_guest_id_guests_event_id_id_fk" FOREIGN KEY ("event_id","guest_id") REFERENCES "wcm"."guests"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wcm"."guest_sessions" ADD CONSTRAINT "guest_sessions_event_id_guest_id_guests_event_id_id_fk" FOREIGN KEY ("event_id","guest_id") REFERENCES "wcm"."guests"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wcm"."uploads" ADD CONSTRAINT "uploads_event_id_guest_id_guest_quotas_event_id_guest_id_fk" FOREIGN KEY ("event_id","guest_id") REFERENCES "wcm"."guest_quotas"("event_id","guest_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wcm"."uploads" ADD CONSTRAINT "uploads_event_id_guest_id_batch_id_upload_batches_event_id_guest_id_id_fk" FOREIGN KEY ("event_id","guest_id","batch_id") REFERENCES "wcm"."upload_batches"("event_id","guest_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_guest" ON "wcm"."guest_sessions" USING btree ("event_id","guest_id");--> statement-breakpoint
CREATE INDEX "upload_expiry_lookup" ON "wcm"."uploads" USING btree ("event_id","guest_id","quota_state","expires_at");