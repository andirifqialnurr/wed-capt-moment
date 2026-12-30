import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database, Transaction } from "../db/client";
import { adminAudits, driveAttempts, driveConnections, eventAdmins, events } from "../db/schema";
import { BackendError } from "../errors";
import { Foundation } from "../foundation";
import type { AdminActor } from "./auth";
import { mfaRequired } from "./config";

const clock = sql`clock_timestamp()`;
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const denied = () => new BackendError(404, "ADMIN_EVENT_NOT_FOUND", "Acara tidak tersedia untuk akun ini.");
const stale = () => new BackendError(409, "DRIVE_FLOW_EXPIRED", "Alur koneksi sudah dipakai, diganti, atau kedaluwarsa. Mulai koneksi baru.");
export type DriveAttempt = typeof driveAttempts.$inferSelect;
export const stateSchema = z.string().regex(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/).refine(value => z.uuid().safeParse(value.split(".")[0]).success);
export const verifierSchema = z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/);
export function assertMfa(actor: AdminActor) {
  if (actor.aal !== "aal2" || !actor.factors.some(factor => factor.verified)) throw mfaRequired();
}

export class AdminStore {
  constructor(readonly db: Database) {}
  rate(scope: string, limit: number) { return new Foundation(this.db).rate(`admin:${scope}`, limit); }
  async hasMembership(userId: string) {
    return (await this.db.select({ id: eventAdmins.eventId }).from(eventAdmins).where(and(eq(eventAdmins.userId, userId), isNull(eventAdmins.revokedAt))).limit(1)).length > 0;
  }
  private async member(tx: Database | Transaction, actor: AdminActor, eventId: string, owner = true) {
    assertMfa(actor);
    if (!z.uuid().safeParse(eventId).success) throw denied();
    const [member] = await tx.select().from(eventAdmins).where(and(eq(eventAdmins.eventId, eventId), eq(eventAdmins.userId, actor.userId), isNull(eventAdmins.revokedAt)));
    if (!member || owner && member.role !== "owner") throw denied();
    return member;
  }
  async list(actor: AdminActor) {
    assertMfa(actor);
    const rows = await this.db.select({ id: events.id, slug: events.slug, title: events.title, role: eventAdmins.role, status: driveConnections.status, connectedAt: driveConnections.connectedAt }).from(events)
      .innerJoin(eventAdmins, and(eq(eventAdmins.eventId, events.id), eq(eventAdmins.userId, actor.userId), isNull(eventAdmins.revokedAt)))
      .leftJoin(driveConnections, and(eq(driveConnections.eventId, events.id), eq(driveConnections.status, "connected")))
      .orderBy(asc(events.createdAt));
    return rows.map(row => ({ id: row.id, slug: row.slug, title: row.title, role: row.role, driveConnected: row.status === "connected", connectedAt: row.connectedAt?.toISOString() ?? null, mediaUploadAvailable: false as const }));
  }
  async start(actor: AdminActor, eventId: string, state: string, verifier: string, project: string) {
    if (!stateSchema.safeParse(state).success || !verifierSchema.safeParse(verifier).success) throw stale();
    if (!z.uuid().safeParse(eventId).success) throw denied();
    await this.rate(`drive:${actor.userId}`, 12);
    return this.db.transaction(async tx => {
      await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)).for("update");
      await this.member(tx, actor, eventId);
      await tx.update(driveAttempts).set({ status: "superseded" }).where(and(eq(driveAttempts.eventId, eventId), inArray(driveAttempts.status, ["pending", "exchanging"])));
      await tx.update(driveConnections).set({ status: "superseded", retiredAt: clock }).where(and(eq(driveConnections.eventId, eventId), eq(driveConnections.status, "pending")));
      const connectionId = randomUUID();
      const secretName = `projects/${project}/secrets/wcm-drive-${connectionId}`;
      await tx.insert(driveConnections).values({ id: connectionId, eventId, ownerId: actor.userId, secretName });
      const [attempt] = await tx.insert(driveAttempts).values({ id: state.split(".")[0], eventId, ownerId: actor.userId, sessionId: actor.sessionId, connectionId, stateDigest: digest(state), verifierDigest: digest(verifier), expiresAt: sql`${clock} + interval '10 minutes'` }).returning();
      await tx.insert(adminAudits).values({ eventId, actorId: actor.userId, action: "drive_start" });
      return { attempt, secretName };
    });
  }
  async claim(actor: AdminActor, state: string, verifier: string) {
    if (!stateSchema.safeParse(state).success || !verifierSchema.safeParse(verifier).success) throw stale();
    const [candidate] = await this.db.select().from(driveAttempts).where(and(eq(driveAttempts.stateDigest, digest(state)), eq(driveAttempts.verifierDigest, digest(verifier)), eq(driveAttempts.ownerId, actor.userId), eq(driveAttempts.sessionId, actor.sessionId)));
    if (!candidate) throw stale();
    return this.db.transaction(async tx => {
      await tx.select({ id: events.id }).from(events).where(eq(events.id, candidate.eventId)).for("update");
      await this.member(tx, actor, candidate.eventId);
      const [claimed] = await tx.update(driveAttempts).set({ status: "exchanging", claimedAt: clock }).where(and(eq(driveAttempts.id, candidate.id), eq(driveAttempts.status, "pending"), sql`${driveAttempts.expiresAt} > ${clock}`)).returning();
      if (!claimed) throw stale();
      const [connection] = await tx.select().from(driveConnections).where(eq(driveConnections.id, claimed.connectionId));
      if (!connection || connection.status !== "pending") throw stale();
      return { attempt: claimed, secretName: connection.secretName, verifier };
    });
  }
  async activate(actor: AdminActor, attempt: DriveAttempt, version: string) {
    return this.db.transaction(async tx => {
      await tx.select({ id: events.id }).from(events).where(eq(events.id, attempt.eventId)).for("update");
      await this.member(tx, actor, attempt.eventId);
      const [pending] = await tx.select().from(driveAttempts).where(and(eq(driveAttempts.id, attempt.id), eq(driveAttempts.eventId, attempt.eventId), eq(driveAttempts.connectionId, attempt.connectionId), eq(driveAttempts.ownerId, actor.userId), eq(driveAttempts.sessionId, actor.sessionId), eq(driveAttempts.status, "exchanging"), sql`${driveAttempts.claimedAt} + interval '2 minutes' > ${clock}`)).for("update");
      const [connection] = await tx.select().from(driveConnections).where(eq(driveConnections.id, attempt.connectionId)).for("update");
      if (!pending || !connection || connection.eventId !== attempt.eventId || connection.ownerId !== actor.userId || connection.status !== "pending" || !version.startsWith(`${connection.secretName}/versions/`) || !/^\d+$/.test(version.slice(`${connection.secretName}/versions/`.length))) throw stale();
      await tx.update(driveConnections).set({ status: "superseded", retiredAt: clock }).where(and(eq(driveConnections.eventId, attempt.eventId), eq(driveConnections.status, "connected")));
      await tx.update(driveConnections).set({ status: "connected", secretVersion: version, connectedAt: clock }).where(eq(driveConnections.id, connection.id));
      await tx.update(driveAttempts).set({ status: "complete" }).where(eq(driveAttempts.id, pending.id));
      await tx.insert(adminAudits).values({ eventId: attempt.eventId, actorId: actor.userId, action: "drive_connected" });
    });
  }
  async fail(attempt: DriveAttempt) {
    await this.db.transaction(async tx => {
      await tx.select({ id: events.id }).from(events).where(eq(events.id, attempt.eventId)).for("update");
      await tx.update(driveAttempts).set({ status: "failed" }).where(and(eq(driveAttempts.id, attempt.id), inArray(driveAttempts.status, ["pending", "exchanging"])));
      await tx.update(driveConnections).set({ status: "failed", retiredAt: clock }).where(and(eq(driveConnections.id, attempt.connectionId), eq(driveConnections.status, "pending")));
      await tx.insert(adminAudits).values({ eventId: attempt.eventId, actorId: attempt.ownerId, action: "drive_failed" });
    });
  }
  async disconnect(actor: AdminActor, eventId: string) {
    if (!z.uuid().safeParse(eventId).success) throw denied();
    await this.rate(`drive:${actor.userId}`, 12);
    return this.db.transaction(async tx => {
      await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)).for("update");
      await this.member(tx, actor, eventId);
      await tx.update(driveAttempts).set({ status: "superseded" }).where(and(eq(driveAttempts.eventId, eventId), inArray(driveAttempts.status, ["pending", "exchanging"])));
      await tx.update(driveConnections).set({ status: "disconnected", retiredAt: clock }).where(and(eq(driveConnections.eventId, eventId), inArray(driveConnections.status, ["connected", "pending"])));
      await tx.insert(adminAudits).values({ eventId, actorId: actor.userId, action: "drive_disconnected" });
      return { driveConnected: false as const, credentialCleanupPending: true as const };
    });
  }
  async cleanupCandidates(limit = 100) {
    await this.db.transaction(async tx => {
      const expired = await tx.update(driveAttempts).set({ status: "failed" }).where(and(inArray(driveAttempts.status, ["pending", "exchanging"]), sql`CASE WHEN ${driveAttempts.claimedAt} IS NULL THEN ${driveAttempts.expiresAt} ELSE ${driveAttempts.claimedAt} + interval '2 minutes' END < ${clock}`)).returning({ id: driveAttempts.connectionId });
      if (expired.length) await tx.update(driveConnections).set({ status: "failed", retiredAt: clock }).where(and(inArray(driveConnections.id, expired.map(row => row.id)), eq(driveConnections.status, "pending")));
    });
    // Revisit retired references, including earlier 404s, to reconcile late cloud writes after a crash.
    return this.db.select({ id: driveConnections.id, secretName: driveConnections.secretName }).from(driveConnections).where(and(ne(driveConnections.status, "connected"), ne(driveConnections.status, "pending"), sql`${driveConnections.retiredAt} < ${clock} - interval '3 minutes'`)).orderBy(sql`COALESCE(${driveConnections.secretDeletedAt}, ${driveConnections.retiredAt})`).limit(limit);
  }
  async secretDeleted(id: string) {
    await this.db.update(driveConnections).set({ secretDeletedAt: clock }).where(and(eq(driveConnections.id, id), ne(driveConnections.status, "connected"), ne(driveConnections.status, "pending")));
  }
}
