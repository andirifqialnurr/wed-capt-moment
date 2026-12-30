CREATE TABLE "wcm"."admin_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"action" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_audit_action" CHECK ("wcm"."admin_audit_logs"."action" IN ('drive_start', 'drive_connected', 'drive_failed', 'drive_disconnected', 'admin_grant', 'admin_revoke'))
);
--> statement-breakpoint
ALTER TABLE "wcm"."admin_audit_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wcm"."drive_oauth_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"owner_admin_id" uuid NOT NULL,
	"admin_session_id" uuid NOT NULL,
	"state_digest" varchar(64) NOT NULL,
	"verifier_digest" varchar(64) NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"claimed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "drive_oauth_attempts_connection_id_unique" UNIQUE("connection_id"),
	CONSTRAINT "drive_oauth_attempts_state_digest_unique" UNIQUE("state_digest"),
	CONSTRAINT "drive_attempt_digest" CHECK ("wcm"."drive_oauth_attempts"."state_digest" ~ '^[0-9a-f]{64}$' AND "wcm"."drive_oauth_attempts"."verifier_digest" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "drive_attempt_status" CHECK ("wcm"."drive_oauth_attempts"."status" IN ('pending', 'exchanging', 'complete', 'failed', 'superseded')),
	CONSTRAINT "drive_attempt_expiry" CHECK ("wcm"."drive_oauth_attempts"."expires_at" > "wcm"."drive_oauth_attempts"."created_at"),
	CONSTRAINT "drive_attempt_claim" CHECK ("wcm"."drive_oauth_attempts"."status" NOT IN ('exchanging', 'complete') OR "wcm"."drive_oauth_attempts"."claimed_at" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "wcm"."drive_oauth_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wcm"."drive_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"owner_admin_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"secret_name" varchar(250) NOT NULL,
	"secret_version" varchar(280),
	"secret_deleted_at" timestamp with time zone,
	"connected_at" timestamp with time zone,
	"retired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "drive_connections_secret_name_unique" UNIQUE("secret_name"),
	CONSTRAINT "drive_connection_identity" UNIQUE("id","event_id","owner_admin_id"),
	CONSTRAINT "drive_connection_status" CHECK ("wcm"."drive_connections"."status" IN ('pending', 'connected', 'disconnected', 'failed', 'superseded')),
	CONSTRAINT "drive_connected_secret" CHECK ("wcm"."drive_connections"."status" <> 'connected' OR ("wcm"."drive_connections"."secret_version" IS NOT NULL AND "wcm"."drive_connections"."connected_at" IS NOT NULL AND "wcm"."drive_connections"."secret_deleted_at" IS NULL AND "wcm"."drive_connections"."retired_at" IS NULL)),
	CONSTRAINT "drive_secret_resource" CHECK ("wcm"."drive_connections"."secret_name" ~ '^projects/[a-z][a-z0-9-]+/secrets/wcm-drive-[0-9a-f-]{36}$' AND ("wcm"."drive_connections"."secret_version" IS NULL OR "wcm"."drive_connections"."secret_version" ~ '^projects/[a-z][a-z0-9-]+/secrets/wcm-drive-[0-9a-f-]{36}/versions/[0-9]+$'))
);
--> statement-breakpoint
ALTER TABLE "wcm"."drive_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wcm"."event_admins" (
	"event_id" uuid NOT NULL,
	"auth_user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_admins_event_id_auth_user_id_pk" PRIMARY KEY("event_id","auth_user_id"),
	CONSTRAINT "admin_role" CHECK ("wcm"."event_admins"."role" IN ('owner', 'moderator'))
);
--> statement-breakpoint
ALTER TABLE "wcm"."event_admins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "wcm"."admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "wcm"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wcm"."drive_oauth_attempts" ADD CONSTRAINT "drive_oauth_attempts_connection_id_event_id_owner_admin_id_drive_connections_id_event_id_owner_admin_id_fk" FOREIGN KEY ("connection_id","event_id","owner_admin_id") REFERENCES "wcm"."drive_connections"("id","event_id","owner_admin_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wcm"."drive_connections" ADD CONSTRAINT "drive_connections_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "wcm"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wcm"."event_admins" ADD CONSTRAINT "event_admins_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "wcm"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "one_connected_drive_per_event" ON "wcm"."drive_connections" USING btree ("event_id") WHERE "wcm"."drive_connections"."status" = 'connected';
--> statement-breakpoint
ALTER TABLE wcm.event_admins FORCE ROW LEVEL SECURITY;
ALTER TABLE wcm.drive_connections FORCE ROW LEVEL SECURITY;
ALTER TABLE wcm.drive_oauth_attempts FORCE ROW LEVEL SECURITY;
ALTER TABLE wcm.admin_audit_logs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON wcm.event_admins, wcm.drive_connections, wcm.drive_oauth_attempts, wcm.admin_audit_logs FROM PUBLIC;
GRANT SELECT ON wcm.event_admins TO wcm_backend;
GRANT SELECT, INSERT, UPDATE ON wcm.drive_connections, wcm.drive_oauth_attempts TO wcm_backend;
GRANT SELECT, INSERT ON wcm.admin_audit_logs TO wcm_backend;
CREATE POLICY wcm_admin_membership_read ON wcm.event_admins FOR SELECT TO wcm_backend USING (true);
CREATE POLICY wcm_drive_connection_access ON wcm.drive_connections FOR ALL TO wcm_backend USING (true) WITH CHECK (true);
CREATE POLICY wcm_drive_attempt_access ON wcm.drive_oauth_attempts FOR ALL TO wcm_backend USING (true) WITH CHECK (true);
CREATE POLICY wcm_admin_audit_access ON wcm.admin_audit_logs FOR ALL TO wcm_backend USING (true) WITH CHECK (true);
