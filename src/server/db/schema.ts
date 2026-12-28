import { sql } from "drizzle-orm";
import { bigint, boolean, check, foreignKey, index, integer, pgSchema, primaryKey, text, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";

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

export const rateLimits = wcm.table("rate_limits", {
  scope: varchar("scope", { length: 120 }).primaryKey(),
  windowStart: time("window_start").notNull(),
  hits: integer("hits").notNull(),
}, t => [check("rate_positive", sql`${t.hits} > 0`)]).enableRLS();
