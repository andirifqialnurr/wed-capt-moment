import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { temporaryPostgres } from "../../scripts/temporary-postgres";
import { supabaseFixture } from "../helpers/supabase-fixture";
import { connectDatabase, verifyRuntimeRole } from "../../src/server/db/client";
import { migrateDatabase } from "../../src/server/db/migrate";
import * as tables from "../../src/server/db/schema";
import { adminConfig, driveConfig, pkceCookieName } from "../../src/server/admin/config";
import { adminAuth, type AdminActor } from "../../src/server/admin/auth";
import { AdminStore } from "../../src/server/admin/store";
import { DriveConnections } from "../../src/server/admin/drive";
import { handleAdmin } from "../../src/server/admin/http";

let pg: Awaited<ReturnType<typeof temporaryPostgres>>;
let supabase: Awaited<ReturnType<typeof supabaseFixture>>;
let admin: ReturnType<typeof connectDatabase>;
let runtime: ReturnType<typeof connectDatabase>;
let peer: ReturnType<typeof connectDatabase>;
let store: AdminStore;
let config: ReturnType<typeof adminConfig>;
let dc: ReturnType<typeof driveConfig>;
let server: ChildProcess;
let env: Record<string, string>;
let event: typeof tables.events.$inferSelect;
let owner: AdminActor;
let other: AdminActor;
let moderator: AdminActor;
let user: ReturnType<Awaited<ReturnType<typeof supabaseFixture>>["createUser"]>;
let cookies: string;
const emptyFactors = [{ id: randomUUID(), verified: true }];
const actor = (id: string): AdminActor => ({ userId: id, sessionId: randomUUID(), aal: "aal2", factors: emptyFactors });

function fakeDrive(target = store) {
  const credentials = new Map<string, string>();
  const exchange = vi.fn(async () => ({ refreshToken: "fixture-refresh-credential" }));
  const write = vi.fn(async (name: string, token: string) => { credentials.set(name, token); return `${name}/versions/1`; });
  const remove = vi.fn(async (name: string) => { credentials.delete(name); });
  const drive = new DriveConnections(target, dc, {
    oauth: () => ({ authorize: async state => ({ url: `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`, verifier: "v".repeat(64) }), exchange, dispose: vi.fn() }),
    secrets: () => ({ write, remove, close: async () => {} }),
  });
  return { drive, exchange, write, remove, credentials };
}
async function begin(drive: DriveConnections, who = owner, id = event.id) {
  const started = await drive.start(who, id);
  return { ...started, state: new URL(started.url).searchParams.get("state")! };
}
async function complete(drive: DriveConnections, who = owner) {
  const started = await begin(drive, who);
  const claimed = await store.claim(who, started.state, started.verifier);
  await drive.finish(who, claimed, "fixture-google-code");
  return claimed;
}
function jar(response: Response) { return response.headers.getSetCookie().filter(cookie => !cookie.includes("Max-Age=0")).map(cookie => cookie.split(";")[0]).join("; "); }
async function authCookie(who = user, aal: "aal1" | "aal2" = "aal2", expires = 3600) {
  const session = await supabase.session(who, randomUUID(), aal, expires);
  const auth = adminAuth(new NextRequest(`${config.origin}/api/admin/session`), config);
  const result = await auth.client.auth.setSession(session);
  expect(result.error).toBeNull();
  return jar(auth.apply(NextResponse.json({ ok: true })));
}
async function send(path: string, body?: unknown, cookie = cookies, extra: Record<string, string> = {}) {
  return fetch(`${config.origin}/api/admin/${path}`, { method: body === undefined ? "GET" : "POST", redirect: "manual", headers: { Origin: config.origin, ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...extra }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
async function launch() {
  server = spawn("bun", ["--bun", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", new URL(config.origin).port], { env: { ...process.env, ...env, NODE_ENV: "production" }, stdio: "ignore" });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null) throw new Error("Admin production server failed to start");
    if (await fetch(`${config.origin}/icon.svg`).then(response => response.ok).catch(() => false)) return;
    await delay(100);
  }
  throw new Error("Admin production server startup timeout");
}
async function stop() {
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const stopped = new Promise<void>(resolve => server.once("exit", () => resolve()));
    server.kill("SIGTERM"); await stopped;
  }
}

beforeAll(async () => {
  pg = await temporaryPostgres();
  supabase = await supabaseFixture();
  await migrateDatabase(pg.url, true);
  await migrateDatabase(pg.url, true);
  admin = connectDatabase(pg.url, true);
  const password = randomBytes(24).toString("hex");
  await admin.client.unsafe(`CREATE ROLE wcm_admin_runtime LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
  await admin.client`GRANT wcm_backend TO wcm_admin_runtime`;
  const url = new URL(pg.url); url.username = "wcm_admin_runtime"; url.password = password;
  runtime = connectDatabase(url.toString(), true); peer = connectDatabase(url.toString(), true);
  await verifyRuntimeRole(runtime.db);
  store = new AdminStore(runtime.db);
  const port = await new Promise<number>(resolve => { const listener = createServer(); listener.listen(0, "127.0.0.1", () => { const address = listener.address(); const port = typeof address === "object" && address ? address.port : 0; listener.close(() => resolve(port)); }); });
  env = { DATABASE_URL: url.toString(), APP_ORIGIN: `http://127.0.0.1:${port}`, BACKEND_ENV: "local", SUPABASE_URL: supabase.origin, SUPABASE_PUBLISHABLE_KEY: `sb_publishable_${"a".repeat(24)}`, GOOGLE_CLIENT_ID: "123456-fixture.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "fixture-only-google-secret-0000", GOOGLE_REDIRECT_URI: `http://127.0.0.1:${port}/api/admin/drive/callback`, GOOGLE_SECRET_MANAGER_PROJECT_ID: "wcm-fixture" };
  config = adminConfig(env); dc = driveConfig(config, env);
  await launch();
});
beforeEach(async () => {
  await admin.client`TRUNCATE wcm.events, wcm.rate_limits CASCADE`;
  [event] = await runtime.db.insert(tables.events).values({ slug: "admin-fixture", publicId: "admin-fixture", title: "Admin integration fixture", opensAt: new Date(), closesAt: new Date(Date.now() + 3600000) }).returning();
  user = supabase.createUser({ verified: true });
  owner = actor(user.id); other = actor(randomUUID()); moderator = actor(randomUUID());
  await admin.db.insert(tables.eventAdmins).values([{ eventId: event.id, userId: owner.userId, role: "owner" }, { eventId: event.id, userId: moderator.userId, role: "moderator" }]);
  cookies = await authCookie();
});
afterAll(async () => {
  await stop();
  await Promise.all([runtime?.client.end({ timeout: 5 }), peer?.client.end({ timeout: 5 }), admin?.client.end({ timeout: 5 })]);
  await supabase?.close(); await pg?.stop();
});

describe("organizer database boundaries", () => {
  test("all twelve tables force RLS; runtime cannot grant membership or edit audits", async () => {
    const rows = await admin.client`SELECT relrowsecurity, relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='wcm' AND c.relkind='r'`;
    expect(rows).toHaveLength(12);
    expect(rows.every(row => row.relrowsecurity && row.relforcerowsecurity)).toBe(true);
    await expect(runtime.db.insert(tables.eventAdmins).values({ eventId: event.id, userId: other.userId, role: "owner" })).rejects.toMatchObject({ cause: { code: "42501" } });
    await expect(runtime.db.update(tables.adminAudits).set({ action: "drive_connected" })).rejects.toMatchObject({ cause: { code: "42501" } });
  });
  test("MFA and event ownership are required; membership is not taken from user metadata", async () => {
    const fixture = fakeDrive();
    await expect(store.list({ ...owner, aal: "aal1" })).rejects.toMatchObject({ code: "MFA_REQUIRED" });
    await expect(begin(fixture.drive, other)).rejects.toMatchObject({ code: "ADMIN_EVENT_NOT_FOUND" });
    await expect(begin(fixture.drive, moderator)).rejects.toMatchObject({ code: "ADMIN_EVENT_NOT_FOUND" });
    expect((await store.list(moderator))[0].role).toBe("moderator");
    expect(await store.list(other)).toEqual([]);
  });
  test("state and PKCE are stored only as digests and bound to the initiating user/session", async () => {
    const fixture = fakeDrive(); const started = await begin(fixture.drive);
    const rows = await runtime.db.select().from(tables.driveAttempts);
    expect(JSON.stringify(rows)).not.toContain(started.state);
    expect(JSON.stringify(rows)).not.toContain(started.verifier);
    await expect(store.claim({ ...owner, sessionId: randomUUID() }, started.state, started.verifier)).rejects.toMatchObject({ code: "DRIVE_FLOW_EXPIRED" });
    await expect(store.claim(other, started.state, started.verifier)).rejects.toMatchObject({ code: "DRIVE_FLOW_EXPIRED" });
    await expect(store.claim(owner, started.state, "wrong".repeat(16))).rejects.toMatchObject({ code: "DRIVE_FLOW_EXPIRED" });
    expect(fixture.exchange).not.toHaveBeenCalled();
    expect((await store.claim(owner, started.state, started.verifier)).attempt.status).toBe("exchanging");
  });
  test("two database pools cannot claim one callback twice", async () => {
    const started = await begin(fakeDrive().drive);
    const results = await Promise.allSettled([store.claim(owner, started.state, started.verifier), new AdminStore(peer.db).claim(owner, started.state, started.verifier)]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(result => result.status === "rejected")).toHaveLength(1);
  });
  test("successful connection persists references, not access/refresh credential values", async () => {
    const fixture = fakeDrive();
    await complete(fixture.drive);
    const rows = await peer.db.select().from(tables.driveConnections);
    expect(rows).toHaveLength(1); expect(rows[0].status).toBe("connected");
    expect(rows[0].secretVersion).toMatch(/\/versions\/1$/);
    expect(JSON.stringify(rows)).not.toContain("fixture-refresh-credential");
    expect((await new AdminStore(peer.db).list(owner))[0].driveConnected).toBe(true);
    expect(JSON.stringify(await store.list(owner))).not.toContain("projects/");
    expect(fixture.write).toHaveBeenCalledTimes(1);
  });
  test("secret manager failure never activates a new connection", async () => {
    const fixture = fakeDrive(); fixture.write.mockRejectedValueOnce(new Error("fixture-private-credential"));
    const started = await begin(fixture.drive); const claimed = await store.claim(owner, started.state, started.verifier);
    await expect(fixture.drive.finish(owner, claimed, "fixture-code")).rejects.toMatchObject({ code: "DRIVE_UNAVAILABLE" });
    expect((await store.list(owner))[0].driveConnected).toBe(false);
    expect((await runtime.db.select().from(tables.driveConnections))[0].status).toBe("failed");
  });
  test("cancelling Google consent does not exchange a code or write a credential", async () => {
    const fixture = fakeDrive(); const started = await begin(fixture.drive);
    const claimed = await store.claim(owner, started.state, started.verifier);
    await expect(fixture.drive.finish(owner, claimed, undefined, "access_denied")).rejects.toMatchObject({ code: "DRIVE_CONSENT_DECLINED" });
    expect(fixture.exchange).not.toHaveBeenCalled(); expect(fixture.write).not.toHaveBeenCalled();
  });
  test("the newest attempt supersedes older pending/exchanging attempts", async () => {
    const fixture = fakeDrive(); const old = await begin(fixture.drive); const claimed = await store.claim(owner, old.state, old.verifier);
    const next = await begin(fixture.drive);
    await expect(fixture.drive.finish(owner, claimed, "fixture-code")).rejects.toMatchObject({ code: "DRIVE_FLOW_EXPIRED" });
    await fixture.drive.finish(owner, await store.claim(owner, next.state, next.verifier), "fixture-code-new");
    const rows = await runtime.db.select().from(tables.driveConnections);
    expect(rows.filter(row => row.status === "connected")).toHaveLength(1);
    expect(rows.find(row => row.status === "connected")!.id).not.toBe(claimed.attempt.connectionId);
  });
  test("failed reconnect keeps the previous connected reference", async () => {
    const fixture = fakeDrive(); const old = await complete(fixture.drive);
    fixture.write.mockRejectedValueOnce(new Error("fixture-storage-failure"));
    await expect(complete(fixture.drive)).rejects.toMatchObject({ code: "DRIVE_UNAVAILABLE" });
    const [connected] = await runtime.db.select().from(tables.driveConnections).where(eq(tables.driveConnections.status, "connected"));
    expect(connected.id).toBe(old.attempt.connectionId);
  });
  test("revoked membership blocks both claim and activation", async () => {
    const fixture = fakeDrive(); const started = await begin(fixture.drive); const claimed = await store.claim(owner, started.state, started.verifier);
    await admin.db.update(tables.eventAdmins).set({ revokedAt: new Date() }).where(eq(tables.eventAdmins.userId, owner.userId));
    await expect(fixture.drive.finish(owner, claimed, "fixture-code")).rejects.toMatchObject({ code: "ADMIN_EVENT_NOT_FOUND" });
    expect((await runtime.db.select().from(tables.driveConnections))[0].status).not.toBe("connected");
  });
  test("disconnect invalidates pending flow immediately without deleting Drive files", async () => {
    const fixture = fakeDrive(); await complete(fixture.drive);
    const pending = await begin(fixture.drive);
    expect(await store.disconnect(owner, event.id)).toEqual({ driveConnected: false, credentialCleanupPending: true });
    await expect(store.claim(owner, pending.state, pending.verifier)).rejects.toMatchObject({ code: "DRIVE_FLOW_EXPIRED" });
    expect((await store.list(owner))[0].driveConnected).toBe(false);
    expect(fixture.remove).not.toHaveBeenCalled();
  });
  test("expired state cannot be revived, and cleanup never deletes an active reference", async () => {
    const fixture = fakeDrive(); await complete(fixture.drive);
    const started = await begin(fixture.drive);
    await runtime.db.update(tables.driveAttempts).set({ createdAt: sql`clock_timestamp() - interval '2 hours'`, expiresAt: sql`clock_timestamp() - interval '1 hour'` }).where(eq(tables.driveAttempts.id, started.id));
    await expect(store.claim(owner, started.state, started.verifier)).rejects.toMatchObject({ code: "DRIVE_FLOW_EXPIRED" });
    await fixture.drive.cleanup();
    await runtime.db.update(tables.driveConnections).set({ retiredAt: sql`clock_timestamp() - interval '4 minutes'` }).where(eq(tables.driveConnections.status, "failed"));
    const result = await fixture.drive.cleanup();
    expect(result.deletedOrAbsent).toBe(1);
    expect(fixture.remove).toHaveBeenCalledTimes(1);
    expect((await store.list(owner))[0].driveConnected).toBe(true);
    expect((await fixture.drive.cleanup()).checked).toBe(1);
  });
  test("ambiguous activation acknowledgements preserve possibly committed credentials", async () => {
    const fixture = fakeDrive(); const activate = store.activate.bind(store);
    const spy = vi.spyOn(store, "activate").mockImplementationOnce(async (...args) => { await activate(...args); throw new Error("fixture-commit-ack-lost"); });
    try {
      await expect(complete(fixture.drive)).rejects.toMatchObject({ code: "DRIVE_UNAVAILABLE" });
      expect((await store.list(owner))[0].driveConnected).toBe(true);
      expect(fixture.remove).not.toHaveBeenCalled();
      expect((await fixture.drive.cleanup()).checked).toBe(0);
    } finally { spy.mockRestore(); }
  });
  test("event deletion cannot lose cloud reference tombstones", async () => {
    await complete(fakeDrive().drive);
    await expect(runtime.db.delete(tables.events).where(eq(tables.events.id, event.id))).rejects.toMatchObject({ cause: { code: "23503" } });
  });
});

describe("production Next.js admin API with local Supabase protocol fixture", () => {
  test("anonymous and guest sessions do not authorize Drive operations", async () => {
    expect((await (await send("session", undefined, "")).json()).data.stage).toBe("login");
    const response = await send("drive/connect", { eventId: event.id }, "wcm-dev-admin-fixture=fixture-guest-token", { "X-Admin-User": owner.userId });
    expect(response.status).toBe(401); expect((await response.json()).code).toBe("ADMIN_SESSION_REQUIRED");
  });
  test("tampered JWT assurance claims cannot authorize an organizer", async () => {
    const session = await supabase.session(user, randomUUID(), "aal1");
    const parts = session.access_token.split(".");
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    payload.aal = "aal2";
    parts[1] = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const value = `base64-${Buffer.from(JSON.stringify({ ...session, access_token: parts.join(".") })).toString("base64url")}`;
    const response = await send("drive/connect", { eventId: event.id }, `${config.cookieName}=${value}`);
    expect(response.status).toBe(401);
    expect((await runtime.db.select().from(tables.driveAttempts)).length).toBe(0);
  });
  test("Supabase anonymous identities are not organizer accounts even if assigned by mistake", async () => {
    const anonymous = supabase.createUser({ verified: true, anonymous: true });
    await admin.db.insert(tables.eventAdmins).values({ eventId: event.id, userId: anonymous.id, role: "owner" });
    const response = await send("drive/connect", { eventId: event.id }, await authCookie(anonymous));
    expect(response.status).toBe(401);
  });
  test("password login is rate-limited in PostgreSQL before excess provider requests", async () => {
    const before = supabase.calls.login;
    for (let index = 0; index < 10; index++) expect((await send("login", { email: user.email, password: "incorrect-fixture-password" }, "")).status).toBe(401);
    const limited = await send("login", { email: user.email, password: "incorrect-fixture-password" }, "");
    expect(limited.status).toBe(429);
    expect(supabase.calls.login - before).toBe(10);
  });
  test("password login issues HttpOnly cookies, never JSON auth tokens", async () => {
    const response = await send("login", { email: user.email, password: user.password }, "");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")?.includes("HttpOnly")).toBe(true);
    expect(/samesite=lax/i.test(response.headers.get("set-cookie") || "")).toBe(true);
    expect(response.headers.get("set-cookie")?.includes("Max-Age=2592000")).toBe(true);
    const text = await response.text();
    expect(text).not.toContain("access_token"); expect(text).not.toContain("refresh_token"); expect(text).not.toContain(user.password);
    const next = await send("session", undefined, jar(response));
    expect((await next.json()).data.stage).toBe("mfa");
  });
  test("MFA enrollment and verification update the SDK cookie and unlock only assigned events", async () => {
    const setupUser = supabase.createUser();
    await admin.db.insert(tables.eventAdmins).values({ eventId: event.id, userId: setupUser.id, role: "owner" });
    const login = await send("login", { email: setupUser.email, password: setupUser.password }, "");
    const initial = jar(login);
    const enrolled = await send("mfa/enroll", {}, initial);
    const data = (await enrolled.json()).data;
    expect(enrolled.status).toBe(200); expect(data.qr).toMatch(/^data:image\/png;base64,/);
    expect(enrolled.headers.get("cache-control")).toContain("no-store");
    const wrong = await send("mfa/verify", { factorId: data.factorId, code: "000000" }, initial);
    expect(wrong.status).toBe(401);
    const verified = await send("mfa/verify", { factorId: data.factorId, code: "123456" }, initial);
    expect(verified.status).toBe(200);
    const ready = await send("session", undefined, jar(verified));
    const view = (await ready.json()).data;
    expect(view.stage).toBe("ready"); expect(view.events).toHaveLength(1);
    expect(view.events[0].mediaUploadAvailable).toBe(false);
  });
  test("aal1 cannot start OAuth by posting an MFA flag", async () => {
    const cookie = await authCookie(user, "aal1");
    const response = await send("drive/connect", { eventId: event.id, aal: "aal2" }, cookie);
    expect(response.status).toBe(403); expect((await response.json()).code).toBe("MFA_REQUIRED");
  });
  test("signed tokens from an unassigned user do not inherit owner metadata", async () => {
    const unassigned = supabase.createUser({ verified: true });
    const response = await send("drive/connect", { eventId: event.id }, await authCookie(unassigned));
    expect(response.status).toBe(403); expect((await response.json()).code).toBe("ADMIN_NOT_ASSIGNED");
  });
  test("Origin and body limits apply before sensitive actions", async () => {
    expect((await send("drive/connect", { eventId: event.id }, cookies, { Origin: "https://external.invalid" })).status).toBe(403);
    expect((await send("login", { email: user.email, password: "x".repeat(9000) }, "")).status).toBe(413);
    expect((await send("mfa/verify", { factorId: randomUUID(), code: "123456" })).status).toBe(422);
  });
  test("connect response contains an authorization URL and bound HttpOnly verifier, not tokens", async () => {
    const response = await send("drive/connect", { eventId: event.id });
    expect(response.status).toBe(200);
    const result = await response.json(); const url = new URL(result.data.authorizationUrl);
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent select_account");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(JSON.stringify(result)).not.toContain("refresh_token");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const callback = new URL(dc.redirectUri); callback.searchParams.set("state", url.searchParams.get("state")!); callback.searchParams.set("code", "fixture-code-must-not-reach-google");
    const rejected = await fetch(callback, { headers: { Cookie: cookies }, redirect: "manual" });
    expect(rejected.status).toBe(303);
    expect(rejected.headers.get("location")).toContain("DRIVE_FLOW_EXPIRED");
    expect(rejected.headers.get("location")).not.toContain("fixture-code-must-not-reach-google");
  });
  test("callback controller with injected provider cleans its URL and cannot be replayed", async () => {
    const fixture = fakeDrive();
    const authRequest = new NextRequest(`${config.origin}/api/admin/session`, { headers: { Cookie: cookies } });
    const authenticated = await adminAuth(authRequest, config).actor(true);
    const started = await begin(fixture.drive, authenticated);
    const url = new URL(dc.redirectUri); url.search = new URLSearchParams({ state: started.state, code: "fixture-code-private" }).toString();
    const header = `${cookies}; ${pkceCookieName(started.id, config.secure)}=${started.verifier}`;
    const deps = { config, db: runtime.db, drive: fixture.drive, driveConfig: dc };
    const response = await handleAdmin(new NextRequest(url, { headers: { Cookie: header } }), ["drive", "callback"], deps);
    expect(response.status).toBe(303); expect(response.headers.get("location")).toBe(`${config.origin}/admin?drive=connected`);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    const repeated = await handleAdmin(new NextRequest(url, { headers: { Cookie: header } }), ["drive", "callback"], deps);
    expect(repeated.headers.get("location")).toContain("DRIVE_FLOW_EXPIRED");
    expect(fixture.exchange).toHaveBeenCalledTimes(1);
  });
  test("persistent connection metadata survives an application-process restart", async () => {
    await complete(fakeDrive().drive);
    await stop(); await launch();
    const response = await send("session");
    expect((await response.json()).data.events[0].driveConnected).toBe(true);
  });
  test("logout clears server-managed auth cookies", async () => {
    const response = await send("logout", {});
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });
  test("operator CLI grants/revokes membership and disables the affected connection", async () => {
    await complete(fakeDrive().drive);
    const command = spawn("bun", ["--conditions=react-server", "scripts/admin.ts", "revoke", "--event", event.slug, "--user-id", owner.userId], { env: { ...process.env, ...env, DATABASE_MIGRATION_URL: pg.url }, stdio: "ignore" });
    expect(await new Promise<number | null>(resolve => command.once("exit", resolve))).toBe(0);
    expect((await store.list(owner))).toEqual([]);
    expect((await runtime.db.select().from(tables.driveConnections))[0].status).toBe("disconnected");
  });
});
