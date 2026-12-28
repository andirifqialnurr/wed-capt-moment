import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, isNull, lte, sql } from "drizzle-orm";
import type { Database, Transaction } from "./db/client";
import { events, capacities, guests, sessions, quotas, batches, uploads, rateLimits } from "./db/schema";
import { BackendError } from "./errors";
import { PHOTO_LIMIT, RESERVATION_BYTES, RESERVATION_SECONDS, reserveSchema, validatedImageSchema, keySchema, slugSchema, type ReservationInput } from "./contracts";

const clock = sql`clock_timestamp()`;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
type Event = typeof events.$inferSelect;
type Account = { event: Event; guestId: string; sessionId: string; expiresAt: Date };
type Upload = typeof uploads.$inferSelect;
type Query = Database | Transaction;
const missing = () => new BackendError(404, "NOT_FOUND", "Data tidak tersedia.");
const unauthenticated = () => new BackendError(401, "SESSION_REQUIRED", "Sesi browser tidak tersedia atau sudah kedaluwarsa. Tidak diperlukan login Google.");
const guestFilter = (eventId: string, guestId: string) => and(eq(quotas.eventId, eventId), eq(quotas.guestId, guestId));

export function uploadView(upload: Upload) {
  return { id: upload.id, source: upload.source, name: upload.name, status: upload.status, quotaState: upload.quotaState, expiresAt: upload.expiresAt.toISOString() };
}

export class Foundation {
  constructor(readonly db: Database, readonly sessionTtl = 2_592_000) {}

  async event(slug: string, query: Query = this.db, lock = false) {
    if (!slugSchema.safeParse(slug).success) throw missing();
    const statement = query.select().from(events).where(eq(events.slug, slug));
    const [event] = await (lock ? statement.for("update") : statement);
    if (!event) throw missing();
    return event;
  }

  async authenticate(query: Query, event: Event, token?: string): Promise<Account> {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw unauthenticated();
    const [session] = await query.select({ id: sessions.id, guestId: sessions.guestId, expiresAt: sessions.expiresAt }).from(sessions)
      .innerJoin(guests, and(eq(guests.id, sessions.guestId), eq(guests.eventId, sessions.eventId)))
      .where(and(eq(sessions.eventId, event.id), eq(sessions.tokenDigest, digest(token)), isNull(sessions.revokedAt), isNull(guests.disabledAt), sql`${sessions.expiresAt} > ${clock}`));
    if (!session) throw unauthenticated();
    return { event, guestId: session.guestId, sessionId: session.id, expiresAt: session.expiresAt };
  }

  async rate(scope: string, limit: number) {
    const minute = sql`date_trunc('minute', clock_timestamp())`;
    const [row] = await this.db.insert(rateLimits).values({ scope, hits: 1, windowStart: minute }).onConflictDoUpdate({
      target: rateLimits.scope,
      set: { windowStart: minute, hits: sql`CASE WHEN ${rateLimits.windowStart} = ${minute} THEN LEAST(${rateLimits.hits} + 1, 1000000) ELSE 1 END` },
    }).returning({ hits: rateLimits.hits });
    if (row.hits > limit) throw new BackendError(429, "RATE_LIMITED", "Terlalu banyak permintaan. Coba kembali sebentar lagi.", 60);
  }

  async session(slug: string, token?: string, rotate = false) {
    const event = await this.event(slug);
    await this.rate(`session:${event.id}`, 600);
    return this.db.transaction(async tx => {
      const current = await this.event(slug, tx, true);
      if (token) {
        const account = await this.authenticate(tx, current, token);
        if (!rotate) return this.sessionResult(tx, account, token);
        const next = randomBytes(32).toString("base64url");
        await tx.update(sessions).set({ revokedAt: clock }).where(eq(sessions.id, account.sessionId));
        const [created] = await tx.insert(sessions).values({ eventId: current.id, guestId: account.guestId, tokenDigest: digest(next), expiresAt: sql`${clock} + ${this.sessionTtl} * interval '1 second'` }).returning();
        return this.sessionResult(tx, { ...account, sessionId: created.id, expiresAt: created.expiresAt }, next);
      }
      if (rotate) throw unauthenticated();
      if (current.issuedGuests >= current.maxGuests) throw new BackendError(409, "EVENT_SESSION_CAPACITY", "Penerimaan sesi acara sedang dibatasi.");
      const [guest] = await tx.insert(guests).values({ eventId: current.id }).returning();
      await tx.insert(quotas).values({ eventId: current.id, guestId: guest.id });
      await tx.update(events).set({ issuedGuests: sql`${events.issuedGuests} + 1` }).where(eq(events.id, current.id));
      const next = randomBytes(32).toString("base64url");
      const [created] = await tx.insert(sessions).values({ eventId: current.id, guestId: guest.id, tokenDigest: digest(next), expiresAt: sql`${clock} + ${this.sessionTtl} * interval '1 second'` }).returning();
      return this.sessionResult(tx, { event: current, guestId: guest.id, sessionId: created.id, expiresAt: created.expiresAt }, next);
    });
  }

  private async sessionResult(tx: Transaction, account: Account, token: string) {
    await this.lockQuota(tx, account.event.id, account.guestId);
    await this.expire(tx, account.event.id, account.guestId);
    return { account, token, quota: await this.quotaView(tx, account.event.id, account.guestId) };
  }

  private async lockQuota(tx: Transaction, eventId: string, guestId: string) {
    const [capacity] = await tx.select().from(capacities).where(eq(capacities.eventId, eventId)).for("update");
    const [quota] = await tx.select().from(quotas).where(guestFilter(eventId, guestId)).for("update");
    if (!capacity || !quota) throw new BackendError(503, "QUOTA_UNAVAILABLE", "Kuota server belum tersedia.");
    return { capacity, quota };
  }

  private async expire(tx: Transaction, eventId: string, guestId: string) {
    const expired = await tx.update(uploads).set({ status: "expired", quotaState: "released", updatedAt: clock })
      .where(and(eq(uploads.eventId, eventId), eq(uploads.guestId, guestId), eq(uploads.quotaState, "reserved"), lte(uploads.expiresAt, clock))).returning({ charge: uploads.chargedBytes });
    if (!expired.length) return;
    const bytes = expired.reduce((sum, row) => sum + row.charge, 0);
    await tx.update(quotas).set({ reservedSlots: sql`${quotas.reservedSlots} - ${expired.length}` }).where(guestFilter(eventId, guestId));
    await tx.update(capacities).set({ reservedBytes: sql`${capacities.reservedBytes} - ${bytes}` }).where(eq(capacities.eventId, eventId));
  }

  private async quotaView(tx: Transaction, eventId: string, guestId: string) {
    const [quota] = await tx.select().from(quotas).where(guestFilter(eventId, guestId));
    return { limit: PHOTO_LIMIT, used: quota.usedSlots, reserved: quota.reservedSlots, remaining: PHOTO_LIMIT - quota.usedSlots - quota.reservedSlots };
  }

  private async account(slug: string, token: string | undefined) {
    const event = await this.event(slug);
    const account = await this.authenticate(this.db, event, token);
    await this.rate(`guest:${account.guestId}`, 120);
    return account;
  }

  async quota(slug: string, token?: string) {
    await this.account(slug, token);
    return this.db.transaction(async tx => {
      const event = await this.event(slug, tx, true);
      const account = await this.authenticate(tx, event, token);
      await this.lockQuota(tx, event.id, account.guestId);
      await this.expire(tx, event.id, account.guestId);
      return this.quotaView(tx, event.id, account.guestId);
    });
  }

  async reserve(slug: string, token: string | undefined, key: string, raw: unknown) {
    const parsed = reserveSchema.safeParse(raw);
    if (!parsed.success || !keySchema.safeParse(key).success) throw new BackendError(422, "INVALID_RESERVATION", "Metadata foto, persetujuan, atau Idempotency-Key tidak valid.");
    const input: ReservationInput = parsed.data;
    const payloadDigest = digest(JSON.stringify(input));
    await this.account(slug, token);
    const result = await this.db.transaction(async tx => {
      const event = await this.event(slug, tx, true);
      const account = await this.authenticate(tx, event, token);
      await this.lockQuota(tx, event.id, account.guestId);
      await this.expire(tx, event.id, account.guestId);
      const owner = and(eq(batches.eventId, event.id), eq(batches.guestId, account.guestId), eq(batches.key, key));
      const [existing] = await tx.select().from(batches).where(owner);
      if (existing) {
        if (existing.payloadDigest !== payloadDigest) throw new BackendError(409, "IDEMPOTENCY_CONFLICT", "Idempotency-Key sudah dipakai untuk pilihan foto yang berbeda.");
        const rows = await tx.select().from(uploads).where(eq(uploads.batchId, existing.id)).orderBy(uploads.position);
        return { replayed: true, batchId: existing.id, uploads: rows.map(uploadView), quota: await this.quotaView(tx, event.id, account.guestId) };
      }
      const [open] = await tx.select({ value: sql<boolean>`${events.uploadEnabled} AND ${events.opensAt} <= ${clock} AND ${events.closesAt} > ${clock}` }).from(events).where(eq(events.id, event.id));
      if (!open.value) throw new BackendError(403, "UPLOAD_CLOSED", "Reservasi pengiriman foto belum dibuka atau sudah ditutup.");
      const { capacity, quota } = await this.lockQuota(tx, event.id, account.guestId);
      if (quota.usedSlots + quota.reservedSlots + input.files.length > PHOTO_LIMIT) throw new BackendError(409, "QUOTA_EXCEEDED", "Kuota gabungan 7 foto dan twibbon tidak mencukupi.");
      const charge = input.files.length * RESERVATION_BYTES;
      if (capacity.usedBytes + capacity.reservedBytes + charge > capacity.maxBytes) throw new BackendError(409, "EVENT_CAPACITY", "Kapasitas reservasi acara tidak mencukupi.");
      const [batch] = await tx.insert(batches).values({ eventId: event.id, guestId: account.guestId, key, payloadDigest, consentVersion: input.consentVersion }).returning();
      const rows = await tx.insert(uploads).values(input.files.map((file, position) => {
        const id = randomUUID();
        return { id, eventId: event.id, guestId: account.guestId, batchId: batch.id, position, source: file.source, name: file.name, mimeType: file.mimeType, declaredBytes: file.size, objectKey: `staging/${event.id}/${id}/original`, expiresAt: sql`${clock} + ${RESERVATION_SECONDS} * interval '1 second'` };
      })).returning();
      await tx.update(quotas).set({ reservedSlots: sql`${quotas.reservedSlots} + ${input.files.length}` }).where(guestFilter(event.id, account.guestId));
      await tx.update(capacities).set({ reservedBytes: sql`${capacities.reservedBytes} + ${charge}` }).where(eq(capacities.eventId, event.id));
      return { replayed: false, batchId: batch.id, uploads: rows.sort((a, b) => a.position - b.position).map(uploadView), quota: await this.quotaView(tx, event.id, account.guestId) };
    });
    return { ...result, mediaUploadAvailable: false, driveConnected: false };
  }

  async uploadOwner(id: string, tokenFor: (publicId: string) => string | undefined) {
    const [upload] = await this.db.select().from(uploads).where(eq(uploads.id, id));
    if (!upload) throw missing();
    const [event] = await this.db.select().from(events).where(eq(events.id, upload.eventId));
    const token = tokenFor(event.publicId);
    try {
      const account = await this.authenticate(this.db, event, token);
      if (account.guestId !== upload.guestId) throw missing();
      await this.rate(`guest:${account.guestId}`, 120);
    } catch (error) {
      if (error instanceof BackendError && error.status === 401) throw missing();
      throw error;
    }
    return { event, upload, token };
  }

  async upload(id: string, tokenFor: (publicId: string) => string | undefined, cancel = false) {
    const { event, token } = await this.uploadOwner(id, tokenFor);
    return this.db.transaction(async tx => {
      const locked = await this.event(event.slug, tx, true);
      const account = await this.authenticate(tx, locked, token);
      await this.lockQuota(tx, locked.id, account.guestId);
      await this.expire(tx, locked.id, account.guestId);
      let [upload] = await tx.select().from(uploads).where(and(eq(uploads.id, id), eq(uploads.eventId, locked.id), eq(uploads.guestId, account.guestId))).for("update");
      if (!upload) throw missing();
      if (cancel && upload.quotaState === "committed") throw new BackendError(409, "UPLOAD_COMMITTED", "Foto yang sudah diterima tidak mengembalikan kuota.");
      if (cancel && upload.quotaState === "reserved") {
        [upload] = await tx.update(uploads).set({ status: "cancelled", quotaState: "released", updatedAt: clock }).where(eq(uploads.id, id)).returning();
        await tx.update(quotas).set({ reservedSlots: sql`${quotas.reservedSlots} - 1` }).where(guestFilter(locked.id, account.guestId));
        await tx.update(capacities).set({ reservedBytes: sql`${capacities.reservedBytes} - ${upload.chargedBytes}` }).where(eq(capacities.eventId, locked.id));
      }
      return { upload: uploadView(upload), quota: await this.quotaView(tx, locked.id, account.guestId), mediaUploadAvailable: false };
    });
  }

  async commitValidatedUpload(id: string, verified: unknown) {
    const parsed = validatedImageSchema.safeParse(verified);
    if (!parsed.success) throw new BackendError(422, "INVALID_NORMALIZED_IMAGE", "Metadata hasil normalisasi tidak valid.");
    const image = parsed.data;
    const [found] = await this.db.select().from(uploads).where(eq(uploads.id, id));
    if (!found) throw missing();
    return this.db.transaction(async tx => {
      await tx.select().from(events).where(eq(events.id, found.eventId)).for("update");
      await this.lockQuota(tx, found.eventId, found.guestId);
      await this.expire(tx, found.eventId, found.guestId);
      const [current] = await tx.select().from(uploads).where(eq(uploads.id, id)).for("update");
      if (current.quotaState === "committed") {
        if (current.normalizedBytes !== image.bytes || current.width !== image.width || current.height !== image.height) throw new BackendError(409, "COMMIT_CONFLICT", "Hasil normalisasi berbeda dari commit sebelumnya.");
        return uploadView(current);
      }
      if (current.quotaState !== "reserved") throw new BackendError(409, "RESERVATION_INACTIVE", "Reservasi sudah tidak aktif.");
      const [guest] = await tx.select().from(guests).where(eq(guests.id, current.guestId));
      if (guest.disabledAt) throw new BackendError(403, "GUEST_DISABLED", "Sesi pengunggah dinonaktifkan.");
      const [updated] = await tx.update(uploads).set({ status: "pending_review", quotaState: "committed", normalizedBytes: image.bytes, width: image.width, height: image.height, updatedAt: clock }).where(eq(uploads.id, id)).returning();
      await tx.update(quotas).set({ reservedSlots: sql`${quotas.reservedSlots} - 1`, usedSlots: sql`${quotas.usedSlots} + 1` }).where(guestFilter(current.eventId, current.guestId));
      await tx.update(capacities).set({ reservedBytes: sql`${capacities.reservedBytes} - ${current.chargedBytes}`, usedBytes: sql`${capacities.usedBytes} + ${current.chargedBytes}` }).where(eq(capacities.eventId, current.eventId));
      return uploadView(updated);
    });
  }

  async cleanup(limit = 100) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error("Batas cleanup harus 1–1000.");
    const owners = await this.db.selectDistinct({ eventId: uploads.eventId, guestId: uploads.guestId }).from(uploads).where(and(eq(uploads.quotaState, "reserved"), lte(uploads.expiresAt, clock))).limit(limit);
    for (const owner of owners) await this.db.transaction(async tx => {
      await tx.select().from(events).where(eq(events.id, owner.eventId)).for("update");
      await this.lockQuota(tx, owner.eventId, owner.guestId);
      await this.expire(tx, owner.eventId, owner.guestId);
    });
    return { processedAccounts: owners.length };
  }
}
