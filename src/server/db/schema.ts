import { sql } from "drizzle-orm";
import { bigint, boolean, check, foreignKey, index, integer, pgSchema, primaryKey, text, timestamp, unique, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const wcm = pgSchema("wcm");
const time = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const events = wcm.table("events", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  publicId: varchar("public_id", { length: 48 }).notNull().unique(),
  title: varchar("title", { length: 160 }).notNull(),
  uploadEnabled: boolean("upload_enabled").notNull().default(false),
  opensAt: time("opens_at").notNull(),
  closesAt: time("closes_at").notNull(),
  maxPhotos: integer("max_photos").notNull().default(7),
  issuedGuests: integer("issued_guests").notNull().default(0),
  maxGuests: integer("max_guests").notNull().default(10000),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [
  check("event_slug", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  check("event_public_id", sql`${t.publicId} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  check("event_window", sql`${t.closesAt} > ${t.opensAt}`),
  check("event_seven_photos", sql`${t.maxPhotos} = 7`),
  check("event_guest_capacity", sql`${t.issuedGuests} >= 0 AND ${t.issuedGuests} <= ${t.maxGuests} AND ${t.maxGuests} BETWEEN 1 AND 100000`),
]).enableRLS();

export const capacities = wcm.table("event_capacities", {
  eventId: uuid("event_id").primaryKey().references(() => events.id),
  maxBytes: bigint("max_bytes", { mode: "number" }).notNull(),
  usedBytes: bigint("used_bytes", { mode: "number" }).notNull().default(0),
  reservedBytes: bigint("reserved_bytes", { mode: "number" }).notNull().default(0),
}, t => [check("event_byte_capacity", sql`${t.maxBytes} BETWEEN 14680064 AND 1099511627776 AND ${t.usedBytes} >= 0 AND ${t.reservedBytes} >= 0 AND ${t.usedBytes} + ${t.reservedBytes} <= ${t.maxBytes}`)]).enableRLS();

export const guests = wcm.table("guests", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  disabledAt: time("disabled_at"),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [unique("guest_event_identity").on(t.eventId, t.id)]).enableRLS();

export const sessions = wcm.table("guest_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id").notNull(),
  guestId: uuid("guest_id").notNull(),
  tokenDigest: varchar("token_digest", { length: 64 }).notNull().unique(),
  expiresAt: time("expires_at").notNull(),
  revokedAt: time("revoked_at"),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [
  foreignKey({ columns: [t.eventId, t.guestId], foreignColumns: [guests.eventId, guests.id] }),
  check("session_digest", sql`${t.tokenDigest} ~ '^[0-9a-f]{64}$'`),
  check("session_lifetime", sql`${t.expiresAt} > ${t.createdAt}`),
  index("session_guest").on(t.eventId, t.guestId),
]).enableRLS();

export const quotas = wcm.table("guest_quotas", {
  eventId: uuid("event_id").notNull(),
  guestId: uuid("guest_id").notNull(),
  usedSlots: integer("used_slots").notNull().default(0),
  reservedSlots: integer("reserved_slots").notNull().default(0),
}, t => [
  primaryKey({ columns: [t.eventId, t.guestId] }),
  foreignKey({ columns: [t.eventId, t.guestId], foreignColumns: [guests.eventId, guests.id] }),
  check("guest_seven_slots", sql`${t.usedSlots} >= 0 AND ${t.reservedSlots} >= 0 AND ${t.usedSlots} + ${t.reservedSlots} <= 7`),
]).enableRLS();

export const batches = wcm.table("upload_batches", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id").notNull(),
  guestId: uuid("guest_id").notNull(),
  key: varchar("idempotency_key", { length: 128 }).notNull(),
  payloadDigest: varchar("payload_digest", { length: 64 }).notNull(),
  consentVersion: varchar("consent_version", { length: 48 }).notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [
  foreignKey({ columns: [t.eventId, t.guestId], foreignColumns: [guests.eventId, guests.id] }),
  unique("batch_idempotency").on(t.eventId, t.guestId, t.key),
  unique("batch_owner").on(t.eventId, t.guestId, t.id),
  check("batch_digest", sql`${t.payloadDigest} ~ '^[0-9a-f]{64}$'`),
]).enableRLS();

export const uploads = wcm.table("uploads", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id").notNull(),
  guestId: uuid("guest_id").notNull(),
  batchId: uuid("batch_id").notNull(),
  position: integer("position").notNull(),
  source: text("source").$type<"photo" | "twibbon">().notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  mimeType: varchar("mime_type", { length: 32 }).notNull(),
  declaredBytes: integer("declared_bytes").notNull(),
  chargedBytes: bigint("charged_bytes", { mode: "number" }).notNull().default(14680064),
  objectKey: varchar("object_key", { length: 200 }).notNull().unique(),
  status: text("status").$type<"reserved" | "pending_review" | "cancelled" | "expired">().notNull().default("reserved"),
  quotaState: text("quota_state").$type<"reserved" | "committed" | "released">().notNull().default("reserved"),
  expiresAt: time("expires_at").notNull(),
  normalizedBytes: integer("normalized_bytes"),
  width: integer("width"),
  height: integer("height"),
  createdAt: time("created_at").notNull().defaultNow(),
  updatedAt: time("updated_at").notNull().defaultNow(),
}, t => [
  foreignKey({ columns: [t.eventId, t.guestId], foreignColumns: [quotas.eventId, quotas.guestId] }),
  foreignKey({ columns: [t.eventId, t.guestId, t.batchId], foreignColumns: [batches.eventId, batches.guestId, batches.id] }),
  unique("batch_position").on(t.batchId, t.position),
  check("upload_position", sql`${t.position} BETWEEN 0 AND 6`),
  check("upload_source", sql`${t.source} IN ('photo', 'twibbon')`),
  check("upload_input", sql`${t.declaredBytes} BETWEEN 1 AND 10485760 AND ${t.mimeType} IN ('image/jpeg', 'image/png', 'image/webp')`),
  check("upload_charge", sql`${t.chargedBytes} = 14680064`),
  check("upload_expiry", sql`${t.expiresAt} > ${t.createdAt}`),
  check("upload_state", sql`(${t.status} = 'reserved' AND ${t.quotaState} = 'reserved') OR (${t.status} = 'pending_review' AND ${t.quotaState} = 'committed' AND ${t.normalizedBytes} BETWEEN 1 AND 3145728 AND ${t.width} BETWEEN 1 AND 2560 AND ${t.height} BETWEEN 1 AND 2560 AND ${t.normalizedBytes} IS NOT NULL AND ${t.width} IS NOT NULL AND ${t.height} IS NOT NULL) OR (${t.status} IN ('cancelled', 'expired') AND ${t.quotaState} = 'released')`),
  index("upload_expiry_lookup").on(t.eventId, t.guestId, t.quotaState, t.expiresAt),
]).enableRLS();

export const eventAdmins = wcm.table("event_admins", {
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("auth_user_id").notNull(),
  role: text("role").$type<"owner" | "moderator">().notNull(),
  revokedAt: time("revoked_at"),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.eventId, t.userId] }), check("admin_role", sql`${t.role} IN ('owner', 'moderator')`)]).enableRLS();

export const driveConnections = wcm.table("drive_connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  ownerId: uuid("owner_admin_id").notNull(),
  status: text("status").$type<"pending" | "connected" | "disconnected" | "failed" | "superseded">().notNull().default("pending"),
  secretName: varchar("secret_name", { length: 250 }).notNull().unique(),
  secretVersion: varchar("secret_version", { length: 280 }),
  secretDeletedAt: time("secret_deleted_at"),
  connectedAt: time("connected_at"),
  retiredAt: time("retired_at"),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [
  unique("drive_connection_identity").on(t.id, t.eventId, t.ownerId),
  uniqueIndex("one_connected_drive_per_event").on(t.eventId).where(sql`${t.status} = 'connected'`),
  check("drive_connection_status", sql`${t.status} IN ('pending', 'connected', 'disconnected', 'failed', 'superseded')`),
  check("drive_connected_secret", sql`${t.status} <> 'connected' OR (${t.secretVersion} IS NOT NULL AND ${t.connectedAt} IS NOT NULL AND ${t.secretDeletedAt} IS NULL AND ${t.retiredAt} IS NULL)`),
  check("drive_secret_resource", sql`${t.secretName} ~ '^projects/[a-z][a-z0-9-]+/secrets/wcm-drive-[0-9a-f-]{36}$' AND (${t.secretVersion} IS NULL OR ${t.secretVersion} ~ '^projects/[a-z][a-z0-9-]+/secrets/wcm-drive-[0-9a-f-]{36}/versions/[0-9]+$')`),
]).enableRLS();

export const driveAttempts = wcm.table("drive_oauth_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  connectionId: uuid("connection_id").notNull().unique(),
  eventId: uuid("event_id").notNull(),
  ownerId: uuid("owner_admin_id").notNull(),
  sessionId: uuid("admin_session_id").notNull(),
  stateDigest: varchar("state_digest", { length: 64 }).notNull().unique(),
  verifierDigest: varchar("verifier_digest", { length: 64 }).notNull(),
  status: text("status").$type<"pending" | "exchanging" | "complete" | "failed" | "superseded">().notNull().default("pending"),
  expiresAt: time("expires_at").notNull(),
  claimedAt: time("claimed_at"),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [
  foreignKey({ columns: [t.connectionId, t.eventId, t.ownerId], foreignColumns: [driveConnections.id, driveConnections.eventId, driveConnections.ownerId] }).onDelete("cascade"),
  check("drive_attempt_digest", sql`${t.stateDigest} ~ '^[0-9a-f]{64}$' AND ${t.verifierDigest} ~ '^[0-9a-f]{64}$'`),
  check("drive_attempt_status", sql`${t.status} IN ('pending', 'exchanging', 'complete', 'failed', 'superseded')`),
  check("drive_attempt_expiry", sql`${t.expiresAt} > ${t.createdAt}`),
  check("drive_attempt_claim", sql`${t.status} NOT IN ('exchanging', 'complete') OR ${t.claimedAt} IS NOT NULL`),
]).enableRLS();

export const adminAudits = wcm.table("admin_audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").notNull(),
  action: varchar("action", { length: 32 }).notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [check("admin_audit_action", sql`${t.action} IN ('drive_start', 'drive_connected', 'drive_failed', 'drive_disconnected', 'admin_grant', 'admin_revoke')`)]).enableRLS();

export const rateLimits = wcm.table("rate_limits", {
  scope: varchar("scope", { length: 120 }).primaryKey(),
  windowStart: time("window_start").notNull(),
  hits: integer("hits").notNull(),
}, t => [check("rate_positive", sql`${t.hits} > 0`)]).enableRLS();
