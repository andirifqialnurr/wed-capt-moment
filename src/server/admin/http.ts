import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import type { AdminSession } from "../../lib/admin";
import { getDatabase, type Database } from "../db/client";
import { BackendError } from "../errors";
import { readJson, requireOrigin } from "../http";
import { adminAuth, type AdminAuth } from "./auth";
import { adminConfig, adminUnavailable, driveConfig, pkceCookieName, type AdminConfig, type DriveConfig } from "./config";
import { DriveConnections } from "./drive";
import { AdminStore, stateSchema } from "./store";

type Dependencies = { config?: AdminConfig; db?: Database; auth?: AdminAuth; drive?: DriveConnections; driveConfig?: DriveConfig };
const routes = new Set(["GET:session", "POST:login", "POST:logout", "POST:mfa/enroll", "POST:mfa/verify", "POST:drive/connect", "GET:drive/callback", "POST:drive/disconnect"]);
const invalid = () => new BackendError(422, "ADMIN_INVALID_REQUEST", "Isi permintaan pengelola tidak valid.");
const eventInput = z.object({ eventId: z.uuid() }).strict();
const emptyInput = z.object({}).strict();
const loginInput = z.object({ email: z.email().max(320), password: z.string().min(1).max(1024) }).strict();
const verifyInput = z.object({ factorId: z.uuid(), code: z.string().regex(/^\d{6}$/) }).strict();

export async function handleAdmin(request: NextRequest, action: string[], deps: Dependencies = {}) {
  const requestId = randomUUID();
  const path = action.join("/");
  const callback = path === "drive/callback" && request.method === "GET";
  let config: AdminConfig | undefined;
  let auth: AdminAuth | undefined;
  let consumedAttempt: string | undefined;
  const headers = { "Cache-Control": "private, no-store", Pragma: "no-cache", Vary: "Cookie, Origin", "X-Request-Id": requestId, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
  const apply = (response: NextResponse) => {
    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
    if (consumedAttempt && config) response.cookies.set(pkceCookieName(consumedAttempt, config.secure), "", { path: "/", httpOnly: true, secure: config.secure, sameSite: "lax", maxAge: 0 });
    return auth?.apply(response) ?? response;
  };
  const json = (data: unknown) => apply(NextResponse.json({ data, requestId }));
  try {
    if (!routes.has(`${request.method}:${path}`)) throw new BackendError(404, "NOT_FOUND", "Endpoint tidak tersedia.");
    config = deps.config ?? adminConfig();
    if (request.method === "POST") requireOrigin(request, config.origin);
    auth = deps.auth ?? adminAuth(request, config);
    if (path === "logout") {
      if (!emptyInput.safeParse(await readJson(request, true)).success) throw invalid();
      const result = await auth.client.auth.signOut({ scope: "local" });
      if (result.error) throw adminUnavailable();
      return json({ signedOut: true });
    }
    const store = new AdminStore(deps.db ?? await getDatabase());
    if (path === "login") {
      const parsed = loginInput.safeParse(await readJson(request));
      if (!parsed.success) throw invalid();
      const email = parsed.data.email.trim().toLowerCase();
      await store.rate("login-global", 300);
      await store.rate(`login:${createHash("sha256").update(email).digest("hex")}`, 10);
      const result = await auth.client.auth.signInWithPassword({ email, password: parsed.data.password });
      if (result.error) {
        if (result.error.status && result.error.status >= 500) throw adminUnavailable();
        throw new BackendError(401, "ADMIN_LOGIN_REJECTED", "Email atau kata sandi tidak sesuai, atau akun belum dapat masuk.");
      }
      const actor = await auth.actor();
      if (!await store.hasMembership(actor.userId)) {
        await auth.client.auth.signOut({ scope: "local" });
        throw new BackendError(403, "ADMIN_NOT_ASSIGNED", "Akun belum ditunjuk sebagai pengelola acara.");
      }
      return json({ signedIn: true, mfaRequired: true });
    }
    if (path === "session") {
      let actor;
      try { actor = await auth.actor(); }
      catch (reason) { if (reason instanceof BackendError && reason.code === "ADMIN_SESSION_REQUIRED") return json({ stage: "login" } satisfies AdminSession); throw reason; }
      if (!await store.hasMembership(actor.userId)) return json({ stage: "denied" } satisfies AdminSession);
      if (actor.aal !== "aal2" || !actor.factors.some(factor => factor.verified)) return json({ stage: "mfa", factors: actor.factors } satisfies AdminSession);
      let driveAvailable = true;
      try { if (!deps.driveConfig) driveConfig(config); } catch { driveAvailable = false; }
      return json({ stage: "ready", events: await store.list(actor), driveAvailable } satisfies AdminSession);
    }
    const actor = await auth.actor(path.startsWith("drive/"));
    if (!await store.hasMembership(actor.userId)) throw new BackendError(403, "ADMIN_NOT_ASSIGNED", "Akun belum ditunjuk sebagai pengelola acara.");
    if (path.startsWith("mfa/")) {
      await store.rate(`mfa:${actor.userId}`, 10);
      if (path === "mfa/enroll") {
        if (!emptyInput.safeParse(await readJson(request, true)).success || actor.factors.some(factor => factor.verified)) throw invalid();
        for (const factor of actor.factors) {
          const removed = await auth.client.auth.mfa.unenroll({ factorId: factor.id });
          if (removed.error) throw adminUnavailable();
        }
        const enrolled = await auth.client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Pengelola acara", issuer: "Wed Cap Moment" });
        if (enrolled.error || !enrolled.data || enrolled.data.type !== "totp" || !enrolled.data.totp.uri.startsWith("otpauth://totp/")) throw adminUnavailable();
        const qr = await QRCode.toDataURL(enrolled.data.totp.uri, { width: 320, margin: 4, errorCorrectionLevel: "M" });
        return json({ factorId: enrolled.data.id, qr, manualKey: enrolled.data.totp.secret });
      }
      const parsed = verifyInput.safeParse(await readJson(request));
      if (!parsed.success || !actor.factors.some(factor => factor.id === parsed.data.factorId)) throw invalid();
      const verified = await auth.client.auth.mfa.challengeAndVerify({ factorId: parsed.data.factorId, code: parsed.data.code });
      if (verified.error) throw new BackendError(401, "MFA_CODE_REJECTED", "Kode autentikator belum sesuai. Gunakan kode terbaru dan periksa jam perangkat.");
      await auth.actor(true);
      return json({ verified: true });
    }
    if (path === "drive/disconnect") {
      const parsed = eventInput.safeParse(await readJson(request));
      if (!parsed.success) throw invalid();
      return json(await store.disconnect(actor, parsed.data.eventId));
    }
    const drive = deps.drive ?? new DriveConnections(store, deps.driveConfig ?? driveConfig(config));
    if (path === "drive/connect") {
      const parsed = eventInput.safeParse(await readJson(request));
      if (!parsed.success) throw invalid();
      const started = await drive.start(actor, parsed.data.eventId);
      const response = json({ authorizationUrl: started.url });
      response.cookies.set(pkceCookieName(started.id, config.secure), started.verifier, { path: "/", httpOnly: true, secure: config.secure, sameSite: "lax", maxAge: 600, expires: started.expiresAt });
      return response;
    }
    const params = request.nextUrl.searchParams;
    if (["state", "code", "error"].some(key => params.getAll(key).length > 1) || params.has("code") === params.has("error")) throw invalid();
    const state = params.get("state") || "";
    if (!stateSchema.safeParse(state).success) throw invalid();
    const id = state.split(".")[0];
    const verifier = request.cookies.get(pkceCookieName(id, config.secure))?.value || "";
    const code = params.get("code") || undefined;
    const error = params.get("error") || undefined;
    if (params.has("code") && (!code || code.length > 4096) || params.has("error") && (!error || error.length > 200)) throw invalid();
    const claimed = await store.claim(actor, state, verifier);
    consumedAttempt = id;
    await drive.finish(actor, claimed, code, error);
    return apply(NextResponse.redirect(new URL("/admin?drive=connected", config.origin), 303));
  } catch (reason) {
    const error = reason instanceof BackendError && reason.code !== "BACKEND_UNAVAILABLE" ? reason : adminUnavailable();
    if (callback && config) return apply(NextResponse.redirect(new URL(`/admin?drive=${encodeURIComponent(error.code)}`, config.origin), 303));
    return apply(NextResponse.json({ code: error.code, message: error.message, requestId, retryable: error.status >= 500 || error.status === 429 }, { status: error.status, headers: error.retryAfter ? { "Retry-After": String(error.retryAfter) } : {} }));
  }
}
