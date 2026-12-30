import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { AdminConfig } from "./config";
import { adminRequired, adminUnavailable, mfaRequired } from "./config";

export type AdminActor = { userId: string; sessionId: string; aal: "aal1" | "aal2"; factors: { id: string; verified: boolean }[] };
export type AdminAuth = ReturnType<typeof adminAuth>;

export function adminAuth(request: NextRequest, config: AdminConfig, fetcher: typeof fetch = fetch) {
  const jar = new Map(request.cookies.getAll().map(cookie => [cookie.name, cookie.value]));
  const pending = new Map<string, { value: string; options: CookieOptions }>();
  const client = createServerClient(config.supabaseUrl, config.publishableKey, {
    global: { fetch: (input, init) => fetcher(input, { ...init, signal: AbortSignal.timeout(10000), cache: "no-store" }) },
    cookieOptions: { name: config.cookieName, path: "/", httpOnly: true, secure: config.secure, sameSite: "lax", maxAge: 30 * 24 * 3600 },
    cookies: {
      encode: "tokens-only",
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: cookies => { for (const cookie of cookies) { jar.set(cookie.name, cookie.value); pending.set(cookie.name, cookie); } },
    },
  });
  return {
    client,
    apply(response: NextResponse) {
      for (const [name, cookie] of pending) {
        const maxAge = cookie.options.maxAge === 0 ? 0 : 30 * 24 * 3600;
        response.cookies.set(name, cookie.value, { ...cookie.options, maxAge, expires: new Date(maxAge ? Date.now() + maxAge * 1000 : 0), path: "/", httpOnly: true, secure: config.secure, sameSite: "lax", domain: undefined });
      }
      return response;
    },
    async actor(requireMfa = false): Promise<AdminActor> {
      const session = await client.auth.getSession();
      if (session.error || !session.data.session?.access_token) throw adminRequired();
      const token = session.data.session.access_token;
      const user = await client.auth.getUser(token);
      if (user.error || !user.data.user || user.data.user.is_anonymous) {
        if (user.error?.status && user.error.status >= 500) throw adminUnavailable();
        throw adminRequired();
      }
      const result = await client.auth.getClaims(token);
      const claims = result.data?.claims;
      if (result.error || !claims || claims.sub !== user.data.user.id || claims.iss !== `${config.supabaseUrl}/auth/v1` || !(claims.aud === "authenticated" || Array.isArray(claims.aud) && claims.aud.includes("authenticated")) || !z.uuid().safeParse(claims.sub).success || !z.uuid().safeParse(claims.session_id).success || !["aal1", "aal2"].includes(String(claims.aal))) throw adminRequired();
      const factors = (user.data.user.factors || []).filter(factor => factor.factor_type === "totp").map(factor => ({ id: factor.id, verified: factor.status === "verified" }));
      const actor: AdminActor = { userId: claims.sub, sessionId: String(claims.session_id), aal: claims.aal as "aal1" | "aal2", factors };
      if (requireMfa && (actor.aal !== "aal2" || !factors.some(factor => factor.verified))) throw mfaRequired();
      return actor;
    },
  };
}
