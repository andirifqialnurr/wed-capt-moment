import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { and, eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { temporaryPostgres } from "../../scripts/temporary-postgres";
import { connectDatabase, verifyRuntimeRole } from "../../src/server/db/client";
import { migrateDatabase } from "../../src/server/db/migrate";
import { seedDemoEvent } from "../../src/server/db/seed";
import * as tables from "../../src/server/db/schema";
import { Foundation } from "../../src/server/foundation";
import { backendConfig, cookieName } from "../../src/server/config";
import { CONSENT_VERSION, RESERVATION_BYTES } from "../../src/server/contracts";
import { quota as quotaHandler } from "../../src/server/http";

let pg: Awaited<ReturnType<typeof temporaryPostgres>>;
let admin: ReturnType<typeof connectDatabase>;
let runtime: ReturnType<typeof connectDatabase>;
let second: ReturnType<typeof connectDatabase>;
let service: Foundation;
let peer: Foundation;
let event: typeof tables.events.$inferSelect;
let server: ChildProcess;
let origin: string;
let backendDatabaseUrl: string;
const slug = "backend-test";
const key = () => randomUUID();
const input = (count = 1, source: "photo" | "twibbon" = "photo") => ({ consentVersion: CONSENT_VERSION, files: Array.from({ length: count }, (_, i) => ({ name: `foto-${i}.jpg`, mimeType: "image/jpeg", size: 1200, source })) });
const image = { bytes: 1200, width: 1080, height: 1350 };
const failure = (code: string) => ({ code });

async function createEvent(name = slug, maxBytes = 1024 ** 3) {
  const [created] = await runtime.db.insert(tables.events).values({ slug: name, publicId: name, title: "Backend integration fixture", uploadEnabled: true, opensAt: new Date(Date.now() - 3600000), closesAt: new Date(Date.now() + 3600000) }).returning();
  await runtime.db.insert(tables.capacities).values({ eventId: created.id, maxBytes });
  return created;
}
async function expireReservation(id: string) {
  await runtime.db.update(tables.uploads).set({ createdAt: sql`clock_timestamp() - interval '2 hours'`, expiresAt: sql`clock_timestamp() - interval '1 hour'` }).where(eq(tables.uploads.id, id));
}
async function ledger() {
  const [capacity] = await runtime.db.select().from(tables.capacities).where(eq(tables.capacities.eventId, event.id));
  const rows = await runtime.db.select().from(tables.uploads).where(eq(tables.uploads.eventId, event.id));
  expect(capacity.reservedBytes).toBe(rows.filter(row => row.quotaState === "reserved").reduce((sum, row) => sum + row.chargedBytes, 0));
  expect(capacity.usedBytes).toBe(rows.filter(row => row.quotaState === "committed").reduce((sum, row) => sum + row.chargedBytes, 0));
  const quotas = await runtime.db.select().from(tables.quotas).where(eq(tables.quotas.eventId, event.id));
  for (const quota of quotas) {
    const own = rows.filter(row => row.guestId === quota.guestId);
    expect(quota.reservedSlots).toBe(own.filter(row => row.quotaState === "reserved").length);
    expect(quota.usedSlots).toBe(own.filter(row => row.quotaState === "committed").length);
    expect(quota.reservedSlots + quota.usedSlots).toBeLessThanOrEqual(7);
  }
  return { capacity, rows };
}
async function send(path: string, method = "GET", token?: string, body?: unknown, extra: Record<string, string> = {}) {
  return fetch(`${origin}${path}`, { method, headers: { Origin: origin, ...(token ? { Cookie: `${cookieName(slug, true)}=${token}` } : {}), ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...extra }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
}
async function httpSession() {
  const response = await send(`/api/events/${slug}/session`, "POST");
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")!;
  const token = cookie.match(/^[^=]+=([^;]+)/)![1];
  return { token, cookie, response, json: await response.json() };
}

async function launchApp(url: string) {
  server = spawn("bun", ["--bun", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", new URL(origin).port], { env: { ...process.env, NODE_ENV: "production", DATABASE_URL: url, APP_ORIGIN: origin, BACKEND_ENV: "local" }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null || server.signalCode !== null) throw new Error("Production server gagal dimulai. Jalankan bun run build sebelum tes backend.");
    if (await fetch(`${origin}/icon.svg`).then(r => r.ok).catch(() => false)) return;
    await delay(100);
  }
  throw new Error("Production server belum siap.");
}
async function stopApp() {
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const stopped = new Promise<void>(resolve => server.once("exit", () => resolve()));
    server.kill("SIGTERM");
    await stopped;
  }
}

beforeAll(async () => {
  pg = await temporaryPostgres();
  await migrateDatabase(pg.url, true);
  await migrateDatabase(pg.url, true);
  admin = connectDatabase(pg.url, true);
  const password = randomBytes(24).toString("hex");
  await admin.client.unsafe(`CREATE ROLE wcm_test_runtime LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
  await admin.client`GRANT wcm_backend TO wcm_test_runtime`;
  await admin.client`CREATE ROLE wcm_untrusted NOLOGIN NOSUPERUSER NOBYPASSRLS`;
  await admin.client`GRANT USAGE ON SCHEMA wcm TO wcm_untrusted`;
  await admin.client`GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA wcm TO wcm_untrusted`;
  const url = new URL(pg.url); url.username = "wcm_test_runtime"; url.password = password;
  backendDatabaseUrl = url.toString();
  runtime = connectDatabase(backendDatabaseUrl, true);
  second = connectDatabase(backendDatabaseUrl, true);
  service = new Foundation(runtime.db);
  peer = new Foundation(second.db);
  const port = await new Promise<number>(resolve => { const listener = createServer(); listener.listen(0, "127.0.0.1", () => { const address = listener.address(); const port = typeof address === "object" && address ? address.port : 0; listener.close(() => resolve(port)); }); });
  origin = `http://127.0.0.1:${port}`;
  await launchApp(backendDatabaseUrl);
});

beforeEach(async () => {
  await admin.client`TRUNCATE TABLE wcm.events, wcm.rate_limits CASCADE`;
  event = await createEvent();
});

afterAll(async () => {
  await stopApp();
  await Promise.all([runtime?.client.end({ timeout: 5 }), second?.client.end({ timeout: 5 }), admin?.client.end({ timeout: 5 })]);
  await pg?.stop();
});

describe("PostgreSQL transactions and isolation", () => {
  test("migrations are repeatable, all private tables have forced RLS, runtime is least privilege", async () => {
    const rows = await admin.client`SELECT relrowsecurity, relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='wcm' AND c.relkind='r'`;
    expect(rows).toHaveLength(12);
    expect(rows.every(row => row.relrowsecurity && row.relforcerowsecurity)).toBe(true);
    const [role] = await admin.client`SELECT rolsuper, rolbypassrls, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname='wcm_test_runtime'`;
    expect(Object.values(role)).toEqual([false, false, false, false]);
    await verifyRuntimeRole(runtime.db);
    await expect(verifyRuntimeRole(admin.db)).rejects.toMatchObject({ code: "BACKEND_UNAVAILABLE" });
    await service.session(slug);
    await admin.client.begin(async tx => {
      await tx`SET LOCAL ROLE wcm_untrusted`;
      expect(await tx`SELECT * FROM wcm.events`).toHaveLength(0);
      expect(await tx`SELECT * FROM wcm.guest_sessions`).toHaveLength(0);
    });
    await expect(admin.client.begin(async tx => {
      await tx`SET LOCAL ROLE wcm_untrusted`;
      await tx`INSERT INTO wcm.rate_limits(scope, window_start, hits) VALUES ('untrusted', now(), 1)`;
    })).rejects.toMatchObject({ code: "42501" });
  });

  test("seeding is closed and does not overwrite existing event settings", async () => {
    const first = await seedDemoEvent(runtime.db);
    expect(first.reservationsEnabled).toBe(false);
    await runtime.db.update(tables.events).set({ title: "Configured by organizer" }).where(eq(tables.events.slug, "alya-raka"));
    await seedDemoEvent(runtime.db);
    expect((await service.event("alya-raka")).title).toBe("Configured by organizer");
  });

  test("session reuse persists one guest and stores only the standard token digest", async () => {
    const first = await service.session(slug);
    const again = await peer.session(slug, first.token);
    expect(again.token).toBe(first.token);
    expect(again.account.guestId).toBe(first.account.guestId);
    const rows = await runtime.db.select().from(tables.sessions);
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenDigest).toBe(createHash("sha256").update(first.token).digest("hex"));
    expect(JSON.stringify(rows)).not.toContain(first.token);
  });

  test("rotation preserves quota and invalidates the previous token", async () => {
    const first = await service.session(slug);
    await service.reserve(slug, first.token, key(), input(2));
    const rotated = await service.session(slug, first.token, true);
    expect(rotated.account.guestId).toBe(first.account.guestId);
    expect(rotated.token).not.toBe(first.token);
    await expect(service.quota(slug, first.token)).rejects.toMatchObject(failure("SESSION_REQUIRED"));
    expect(await peer.quota(slug, rotated.token)).toEqual({ limit: 7, used: 0, reserved: 2, remaining: 5 });
  });

  test.each(["invalid", "expired", "revoked", "disabled"])("%s sessions cannot silently receive a fresh quota", async kind => {
    const first = await service.session(slug);
    if (kind === "expired") await runtime.db.update(tables.sessions).set({ createdAt: sql`clock_timestamp() - interval '2 hours'`, expiresAt: sql`clock_timestamp() - interval '1 hour'` });
    if (kind === "revoked") await runtime.db.update(tables.sessions).set({ revokedAt: sql`clock_timestamp()` });
    if (kind === "disabled") await runtime.db.update(tables.guests).set({ disabledAt: sql`clock_timestamp()` });
    await expect(service.session(slug, kind === "invalid" ? randomBytes(32).toString("base64url") : first.token)).rejects.toMatchObject(failure("SESSION_REQUIRED"));
    expect(await runtime.db.select().from(tables.guests)).toHaveLength(1);
  });

  test("session issuance rolls back if capacity configuration is missing", async () => {
    await runtime.db.delete(tables.capacities).where(eq(tables.capacities.eventId, event.id));
    await expect(service.session(slug)).rejects.toMatchObject(failure("QUOTA_UNAVAILABLE"));
    expect(await runtime.db.select().from(tables.guests)).toHaveLength(0);
    expect(await runtime.db.select().from(tables.sessions)).toHaveLength(0);
    expect((await service.event(slug)).issuedGuests).toBe(0);
  });

  test("cookie loss creates a separate anonymous browser identity, not hardware identification", async () => {
    const a = await service.session(slug);
    await service.reserve(slug, a.token, key(), input(7));
    const b = await service.session(slug);
    expect(b.account.guestId).not.toBe(a.account.guestId);
    expect((await service.quota(slug, b.token)).remaining).toBe(7);
  });

  test("sessions and foreign keys cannot cross events", async () => {
    const a = await service.session(slug);
    const other = await createEvent("other-event");
    await expect(service.quota(other.slug, a.token)).rejects.toMatchObject(failure("SESSION_REQUIRED"));
    await expect(runtime.db.insert(tables.sessions).values({ eventId: other.id, guestId: a.account.guestId, tokenDigest: "a".repeat(64), expiresAt: new Date(Date.now() + 3600000) })).rejects.toMatchObject({ cause: { code: "23503" } });
  });

  test("photos and twibbons share seven reserved/committed slots", async () => {
    const { token } = await service.session(slug);
    await service.reserve(slug, token, key(), input(3));
    const framed = await service.reserve(slug, token, key(), input(4, "twibbon"));
    await service.commitValidatedUpload(framed.uploads[0].id, image);
    await expect(service.reserve(slug, token, key(), input())).rejects.toMatchObject(failure("QUOTA_EXCEEDED"));
    expect(await service.quota(slug, token)).toEqual({ limit: 7, used: 1, reserved: 6, remaining: 0 });
    await ledger();
  });

  test("two independent database pools cannot both claim the final slot", async () => {
    const { token } = await service.session(slug);
    await service.reserve(slug, token, key(), input(6));
    const results = await Promise.allSettled([service.reserve(slug, token, key(), input()), peer.reserve(slug, token, key(), input(1, "twibbon"))]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(result => result.status === "rejected")).toHaveLength(1);
    expect((await service.quota(slug, token)).remaining).toBe(0);
    expect((await ledger()).rows).toHaveLength(7);
  });

  test("concurrent idempotent retries have one batch and identical upload IDs", async () => {
    const { token } = await service.session(slug);
    const idempotency = key();
    const [a, b] = await Promise.all([service.reserve(slug, token, idempotency, input(2)), peer.reserve(slug, token, idempotency, input(2))]);
    expect(a.batchId).toBe(b.batchId);
    expect(a.uploads).toEqual(b.uploads);
    expect([a.replayed, b.replayed].sort()).toEqual([false, true]);
    expect((await ledger()).rows).toHaveLength(2);
  });

  test("payload conflicts are rejected, idempotency keys are scoped to guest/event", async () => {
    const a = await service.session(slug);
    const b = await service.session(slug);
    const idempotency = key();
    const first = await service.reserve(slug, a.token, idempotency, input());
    await expect(service.reserve(slug, a.token, idempotency, input(2))).rejects.toMatchObject(failure("IDEMPOTENCY_CONFLICT"));
    const independent = await service.reserve(slug, b.token, idempotency, input());
    expect(independent.batchId).not.toBe(first.batchId);
    await ledger();
  });

  test("event byte capacity is atomic across different guests", async () => {
    await runtime.db.update(tables.capacities).set({ maxBytes: RESERVATION_BYTES * 2 }).where(eq(tables.capacities.eventId, event.id));
    const a = await service.session(slug);
    const b = await service.session(slug);
    const results = await Promise.allSettled([service.reserve(slug, a.token, key(), input(2)), peer.reserve(slug, b.token, key(), input(2))]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect((await ledger()).capacity.reservedBytes).toBe(RESERVATION_BYTES * 2);
  });

  test.each(["disabled", "future", "ended"])("%s upload window denies new reservations", async kind => {
    const { token } = await service.session(slug);
    if (kind === "disabled") await runtime.db.update(tables.events).set({ uploadEnabled: false });
    if (kind === "future") await runtime.db.update(tables.events).set({ opensAt: new Date(Date.now() + 3600000), closesAt: new Date(Date.now() + 7200000) });
    if (kind === "ended") await runtime.db.update(tables.events).set({ opensAt: new Date(Date.now() - 7200000), closesAt: new Date(Date.now() - 3600000) });
    await expect(service.reserve(slug, token, key(), input())).rejects.toMatchObject(failure("UPLOAD_CLOSED"));
    expect((await service.quota(slug, token)).remaining).toBe(7);
    expect((await ledger()).rows).toHaveLength(0);
  });

  test("cancelling twice releases a slot and bytes exactly once", async () => {
    const { token } = await service.session(slug);
    const reserved = await service.reserve(slug, token, key(), input(2));
    const id = reserved.uploads[0].id;
    await Promise.all([service.upload(id, () => token, true), peer.upload(id, () => token, true)]);
    expect((await service.quota(slug, token)).remaining).toBe(6);
    expect((await ledger()).capacity.reservedBytes).toBe(RESERVATION_BYTES);
  });

  test("committing is idempotent and a committed slot cannot be cancelled/refunded", async () => {
    const { token } = await service.session(slug);
    const reserved = await service.reserve(slug, token, key(), input());
    const id = reserved.uploads[0].id;
    await Promise.all([service.commitValidatedUpload(id, image), peer.commitValidatedUpload(id, image)]);
    await expect(service.upload(id, () => token, true)).rejects.toMatchObject(failure("UPLOAD_COMMITTED"));
    await expect(service.commitValidatedUpload(id, { ...image, width: 500 })).rejects.toMatchObject(failure("COMMIT_CONFLICT"));
    expect(await service.quota(slug, token)).toEqual({ limit: 7, used: 1, reserved: 0, remaining: 6 });
    await ledger();
  });

  test("expiry, cancellation and cleanup races cannot double release or revive uploads", async () => {
    const { token } = await service.session(slug);
    const reserved = await service.reserve(slug, token, key(), input());
    const id = reserved.uploads[0].id;
    await expireReservation(id);
    await Promise.all([service.cleanup(), peer.cleanup(), service.upload(id, () => token, true)]);
    await expect(service.commitValidatedUpload(id, image)).rejects.toMatchObject(failure("RESERVATION_INACTIVE"));
    expect(await service.quota(slug, token)).toEqual({ limit: 7, used: 0, reserved: 0, remaining: 7 });
    expect((await ledger()).capacity.reservedBytes).toBe(0);
  });

  test("replaying an expired batch never silently allocates another batch", async () => {
    const { token } = await service.session(slug);
    const idempotency = key();
    const original = await service.reserve(slug, token, idempotency, input());
    await expireReservation(original.uploads[0].id);
    const replay = await service.reserve(slug, token, idempotency, input());
    expect(replay.batchId).toBe(original.batchId);
    expect(replay.uploads[0].status).toBe("expired");
    expect(replay.quota.remaining).toBe(7);
    await ledger();
  });

  test("database constraints reject invalid counters even outside application code", async () => {
    const { account } = await service.session(slug);
    await expect(runtime.db.update(tables.quotas).set({ reservedSlots: 8 }).where(and(eq(tables.quotas.eventId, event.id), eq(tables.quotas.guestId, account.guestId)))).rejects.toMatchObject({ cause: { code: "23514" } });
    await expect(runtime.db.update(tables.capacities).set({ reservedBytes: 1024 ** 3 + 1 }).where(eq(tables.capacities.eventId, event.id))).rejects.toMatchObject({ cause: { code: "23514" } });
    await ledger();
  });

  test("session issuance and guest requests have database-backed limits", async () => {
    await runtime.db.insert(tables.rateLimits).values({ scope: `session:${event.id}`, hits: 600, windowStart: sql`date_trunc('minute', clock_timestamp())` });
    await expect(service.session(slug)).rejects.toMatchObject({ status: 429, retryAfter: 60 });
    expect(await runtime.db.select().from(tables.guests)).toHaveLength(0);
  });
});

describe("real Next.js HTTP endpoints", () => {
  test("public configuration is private-cache-safe and never issues a cookie", async () => {
    const response = await send(`/api/events/${slug}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    const result = await response.json();
    expect(result.data.mediaUploadAvailable).toBe(false);
    expect(result.data.driveConnected).toBe(false);
    expect(result.data.id).toBeUndefined();
    expect(result.requestId).toBe(response.headers.get("x-request-id"));
  });

  test("HttpOnly cookie bootstraps/reuses one session without returning its token in JSON", async () => {
    const first = await httpSession();
    expect(first.cookie).toContain("HttpOnly");
    expect(first.cookie.toLowerCase()).toContain("samesite=lax");
    expect(first.cookie.toLowerCase()).toContain("path=/");
    expect(first.cookie.toLowerCase()).not.toContain("domain=");
    expect(JSON.stringify(first.json)).not.toContain(first.token);
    const again = await send(`/api/events/${slug}/session`, "POST", first.token);
    expect(again.status).toBe(200);
    expect(again.headers.get("set-cookie")).toContain(first.token);
    expect(await runtime.db.select().from(tables.guests)).toHaveLength(1);
  });

  test("GET quota never creates a guest and body/query IDs are not credentials", async () => {
    const response = await send(`/api/events/${slug}/me/quota?guestId=${randomUUID()}`);
    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(await runtime.db.select().from(tables.guests)).toHaveLength(0);
    const invalid = await send(`/api/events/${slug}/session`, "POST", undefined, { guestId: randomUUID() });
    expect(invalid.status).toBe(422);
  });

  test.each([undefined, "null", "https://external.invalid"])("POST rejects origin %s", async supplied => {
    const response = await fetch(`${origin}/api/events/${slug}/session`, { method: "POST", headers: supplied === undefined ? {} : { Origin: supplied } });
    expect(response.status).toBe(403);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(await runtime.db.select().from(tables.guests)).toHaveLength(0);
  });

  test("cross-site metadata is rejected even with a matching Origin", async () => {
    const response = await send(`/api/events/${slug}/session`, "POST", undefined, undefined, { "Sec-Fetch-Site": "cross-site" });
    expect(response.status).toBe(403);
  });

  test("HTTP reservations replay, share quota, omit storage keys and reject a client finalize", async () => {
    const { token } = await httpSession();
    const idempotency = key();
    const first = await send(`/api/events/${slug}/uploads/reserve`, "POST", token, input(7, "twibbon"), { "Idempotency-Key": idempotency });
    expect(first.status).toBe(201);
    const value = (await first.json()).data;
    expect(value.uploads).toHaveLength(7);
    expect(JSON.stringify(value)).not.toContain("objectKey");
    expect(value.mediaUploadAvailable).toBe(false);
    const replay = await send(`/api/events/${slug}/uploads/reserve`, "POST", token, input(7, "twibbon"), { "Idempotency-Key": idempotency });
    expect(replay.status).toBe(200);
    expect((await replay.json()).data.batchId).toBe(value.batchId);
    const extra = await send(`/api/events/${slug}/uploads/reserve`, "POST", token, input(), { "Idempotency-Key": key() });
    expect(extra.status).toBe(409);
    expect((await extra.json()).code).toBe("QUOTA_EXCEEDED");
    expect((await send(`/api/uploads/${value.uploads[0].id}/finalize`, "POST", token, {})).status).toBe(404);
    const refresh = await send(`/api/events/${slug}/session/refresh`, "POST", token);
    expect(refresh.status).toBe(200);
    expect((await refresh.json()).data.quota.remaining).toBe(0);
    expect((await send(`/api/events/${slug}/me/quota`, "GET", token)).status).toBe(401);
    await ledger();
  });

  test("two concurrent HTTP clients with the same cookie cannot reserve an eighth slot", async () => {
    const { token } = await httpSession();
    const reserved = await send(`/api/events/${slug}/uploads/reserve`, "POST", token, input(6), { "Idempotency-Key": key() });
    expect(reserved.status).toBe(201);
    const responses = await Promise.all([
      send(`/api/events/${slug}/uploads/reserve`, "POST", token, input(), { "Idempotency-Key": key() }),
      send(`/api/events/${slug}/uploads/reserve`, "POST", token, input(1, "twibbon"), { "Idempotency-Key": key() }),
    ]);
    expect(responses.map(response => response.status).sort()).toEqual([201, 409]);
    expect((await (await send(`/api/events/${slug}/me/quota`, "GET", token)).json()).data.remaining).toBe(0);
    await ledger();
  });

  test("quota and cookie identity survive an application-process restart", async () => {
    const { token } = await httpSession();
    expect((await send(`/api/events/${slug}/uploads/reserve`, "POST", token, input(2), { "Idempotency-Key": key() })).status).toBe(201);
    await stopApp();
    await launchApp(backendDatabaseUrl);
    const response = await send(`/api/events/${slug}/me/quota`, "GET", token);
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ limit: 7, used: 0, reserved: 2, remaining: 5 });
    expect(await runtime.db.select().from(tables.guests)).toHaveLength(1);
    await ledger();
  });

  test("rotation returns quota atomically even when the guest read limit is exhausted", async () => {
    const { token } = await httpSession();
    const account = await service.authenticate(runtime.db, event, token);
    await runtime.db.insert(tables.rateLimits).values({ scope: `guest:${account.guestId}`, hits: 120, windowStart: sql`date_trunc('minute', clock_timestamp())` });
    const rotated = await send(`/api/events/${slug}/session/refresh`, "POST", token);
    expect(rotated.status).toBe(200);
    const next = rotated.headers.get("set-cookie")!.match(/^[^=]+=([^;]+)/)![1];
    expect(next).not.toBe(token);
    expect((await rotated.json()).data.quota.remaining).toBe(7);
    await expect(service.authenticate(runtime.db, event, token)).rejects.toMatchObject(failure("SESSION_REQUIRED"));
    expect((await service.authenticate(runtime.db, event, next)).guestId).toBe(account.guestId);
  });

  test("status/cancel are owner-only and do not leak another guest's uploads", async () => {
    const a = await httpSession();
    const b = await httpSession();
    const reserved = await service.reserve(slug, a.token, key(), input());
    const id = reserved.uploads[0].id;
    expect((await send(`/api/uploads/${id}`, "GET", b.token)).status).toBe(404);
    expect((await send(`/api/uploads/${id}/cancel`, "POST", b.token)).status).toBe(404);
    expect((await send(`/api/uploads/${id}`, "GET", a.token)).status).toBe(200);
    const cancelled = await send(`/api/uploads/${id}/cancel`, "POST", a.token);
    expect(cancelled.status).toBe(200);
    expect((await cancelled.json()).data.quota.remaining).toBe(7);
    await ledger();
  });

  test.each([
    { ...input(), consentVersion: "unapproved" },
    { ...input(), guestId: "client-controlled" },
    { consentVersion: CONSENT_VERSION, files: [{ ...input().files[0], size: 10485761 }] },
    { consentVersion: CONSENT_VERSION, files: [{ ...input().files[0], mimeType: "image/heic" }] },
    { consentVersion: CONSENT_VERSION, files: [{ ...input().files[0], name: "../outside.jpg" }] },
  ])("invalid reservation metadata is rejected without consuming slots: %j", async body => {
    const { token } = await httpSession();
    expect((await send(`/api/events/${slug}/uploads/reserve`, "POST", token, body, { "Idempotency-Key": key() })).status).toBe(422);
    expect((await service.quota(slug, token)).remaining).toBe(7);
    await ledger();
  });

  test("body limits apply to chunked requests and binary/multipart uploads are unavailable", async () => {
    const { token } = await httpSession();
    const response = await fetch(`${origin}/api/events/${slug}/uploads/reserve`, { method: "POST", headers: { Origin: origin, Cookie: `${cookieName(slug, true)}=${token}`, "Content-Type": "application/json", "Idempotency-Key": key() }, body: new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode("x".repeat(9000))); controller.close(); } }), duplex: "half" } as RequestInit);
    expect(response.status).toBe(413);
    const binary = await fetch(`${origin}/api/events/${slug}/uploads/reserve`, { method: "POST", headers: { Origin: origin, Cookie: `${cookieName(slug, true)}=${token}`, "Content-Type": "multipart/form-data" }, body: "not-a-file-upload" });
    expect(binary.status).toBe(415);
    expect((await service.quota(slug, token)).remaining).toBe(7);
  });

  test("rate limits return retry timing and no new reservation", async () => {
    const { token } = await httpSession();
    const account = await service.authenticate(runtime.db, event, token);
    await runtime.db.insert(tables.rateLimits).values({ scope: `guest:${account.guestId}`, hits: 120, windowStart: sql`date_trunc('minute', clock_timestamp())` }).onConflictDoUpdate({ target: tables.rateLimits.scope, set: { hits: 120, windowStart: sql`date_trunc('minute', clock_timestamp())` } });
    const response = await send(`/api/events/${slug}/uploads/reserve`, "POST", token, input(), { "Idempotency-Key": key() });
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect((await ledger()).rows).toHaveLength(0);
  });

  test("unconfigured backend fails closed without a fake quota or secret details", async () => {
    const previous = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const response = await quotaHandler(new NextRequest(`${origin}/api/events/${slug}/me/quota`), slug);
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({ code: "BACKEND_UNAVAILABLE", retryable: true });
      expect(response.headers.get("set-cookie")).toBeNull();
    } finally { if (previous !== undefined) process.env.DATABASE_URL = previous; }
  });
});

describe("configuration boundaries", () => {
  test("production requires HTTPS and verified TLS, development cookies cannot be production cookies", () => {
    expect(cookieName("ivory-garden", false)).toBe("__Host-wcm-ivory-garden");
    expect(cookieName("ivory-garden", true)).toBe("wcm-dev-ivory-garden");
    const valid = { DATABASE_URL: "postgresql://runtime:placeholder@db.example.invalid/wedding?sslmode=verify-full", APP_ORIGIN: "https://wedding.example.invalid", BACKEND_ENV: "production" };
    expect(backendConfig(valid).local).toBe(false);
    expect(() => backendConfig({ ...valid, APP_ORIGIN: "http://wedding.example.invalid" })).toThrow();
    expect(() => backendConfig({ ...valid, DATABASE_URL: valid.DATABASE_URL.replace("verify-full", "require") })).toThrow();
    expect(() => backendConfig({ ...valid, BACKEND_ENV: "local" })).toThrow();
    expect(() => cookieName("invalid; cookie", false)).toThrow();
    expect(() => backendConfig({ DATABASE_URL: "postgresql://user:placeholder@127.0.0.1/wedding?host=external.invalid", APP_ORIGIN: "http://localhost:3000", BACKEND_ENV: "local" })).toThrow();
    expect(() => backendConfig({ ...valid, DATABASE_URL: `${valid.DATABASE_URL}&sslmode=disable` })).toThrow();
  });
});
