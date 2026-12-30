import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { exportJWK, generateKeyPair, jwtVerify, SignJWT } from "jose";

export async function supabaseFixture() {
  const keys = await generateKeyPair("ES256");
  const jwk = { ...await exportJWK(keys.publicKey), kid: randomUUID(), alg: "ES256", use: "sig" };
  type User = { id: string; email: string; password: string; anonymous: boolean; factors: { id: string; factor_type: "totp"; status: "verified" | "unverified" }[] };
  const users = new Map<string, User>();
  const refresh = new Map<string, { userId: string; sessionId: string; aal: string }>();
  const calls = { login: 0, user: 0, refresh: 0, enroll: 0, verify: 0 };
  let origin = "";
  const userView = (user: User) => ({ id: user.id, aud: "authenticated", role: "authenticated", email: user.email, is_anonymous: user.anonymous, created_at: new Date().toISOString(), app_metadata: { provider: "email", providers: ["email"] }, user_metadata: { role: "owner" }, factors: user.factors });
  async function token(user: User, sessionId: string = randomUUID(), aal = "aal1", expires = 3600) {
    return new SignJWT({ session_id: sessionId, aal, role: "authenticated", is_anonymous: user.anonymous }).setProtectedHeader({ alg: "ES256", kid: jwk.kid, typ: "JWT" }).setIssuer(`${origin}/auth/v1`).setAudience("authenticated").setSubject(user.id).setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) + expires).sign(keys.privateKey);
  }
  async function session(user: User, sessionId: string = randomUUID(), aal = "aal1", expires = 3600) {
    const access_token = await token(user, sessionId, aal, expires);
    const refresh_token = randomBytes(32).toString("hex");
    refresh.set(refresh_token, { userId: user.id, sessionId, aal });
    return { access_token, refresh_token, expires_in: expires, expires_at: Math.floor(Date.now() / 1000) + expires, token_type: "bearer", user: userView(user) };
  }
  const server = createServer(async (request, response) => {
    const json = (status: number, value: unknown) => { response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); response.end(JSON.stringify(value)); };
    try {
      const url = new URL(request.url || "/", origin);
      const path = url.pathname.replace(/^\/auth\/v1/, "");
      if (path === "/.well-known/jwks.json") return json(200, { keys: [jwk] });
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      if (path === "/token") {
        if (url.searchParams.get("grant_type") === "password") {
          calls.login++;
          const user = [...users.values()].find(user => user.email === body.email && user.password === body.password);
          if (!user) return json(400, { msg: "Invalid credentials fixture", error_code: "invalid_credentials" });
          return json(200, await session(user));
        }
        calls.refresh++;
        const record = refresh.get(body.refresh_token);
        if (!record || !users.has(record.userId)) return json(400, { msg: "Invalid refresh fixture", error_code: "refresh_token_not_found" });
        refresh.delete(body.refresh_token);
        return json(200, await session(users.get(record.userId)!, record.sessionId, record.aal));
      }
      const bearer = request.headers.authorization?.replace(/^Bearer /i, "") || "";
      let claims;
      try { claims = (await jwtVerify(bearer, keys.publicKey, { issuer: `${origin}/auth/v1`, audience: "authenticated" })).payload; }
      catch { return json(401, { msg: "Invalid token fixture", error_code: "bad_jwt" }); }
      const user = users.get(String(claims.sub));
      if (!user) return json(401, { msg: "User missing fixture" });
      if (path === "/user") { calls.user++; return json(200, userView(user)); }
      if (path === "/logout") { response.writeHead(204); response.end(); return; }
      if (path === "/factors" && request.method === "POST") {
        calls.enroll++;
        const id = randomUUID();
        user.factors.push({ id, factor_type: "totp", status: "unverified" });
        return json(200, { id, type: "totp", totp: { qr_code: "<svg xmlns=\"http://www.w3.org/2000/svg\"/>", secret: "JBSWY3DPEHPK3PXP", uri: `otpauth://totp/Fixture?secret=JBSWY3DPEHPK3PXP&issuer=Fixture` } });
      }
      const match = path.match(/^\/factors\/([0-9a-f-]+)(?:\/(challenge|verify))?$/);
      if (match) {
        const factor = user.factors.find(factor => factor.id === match[1]);
        if (!factor) return json(404, { msg: "Factor missing fixture" });
        if (request.method === "DELETE") { user.factors = user.factors.filter(item => item.id !== factor.id); return json(200, { id: factor.id }); }
        if (match[2] === "challenge") return json(200, { id: randomUUID(), expires_at: Math.floor(Date.now() / 1000) + 300 });
        if (match[2] === "verify") {
          calls.verify++;
          if (body.code !== "123456") return json(422, { msg: "Invalid OTP fixture", error_code: "mfa_verification_failed" });
          factor.status = "verified";
          return json(200, { ...await session(user, String(claims.session_id), "aal2"), type: "totp" });
        }
      }
      return json(404, { msg: "Unsupported fixture endpoint" });
    } catch { return json(500, { msg: "Fixture failure" }); }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Fixture listener unavailable");
  origin = `http://127.0.0.1:${address.port}`;
  return {
    origin, calls,
    createUser(options: { verified?: boolean; anonymous?: boolean } = {}) {
      const id = randomUUID();
      const user: User = { id, email: `${id}@fixture.invalid`, password: "fixture-only-password-0000", anonymous: options.anonymous || false, factors: options.verified ? [{ id: randomUUID(), factor_type: "totp", status: "verified" }] : [] };
      users.set(id, user);
      return user;
    },
    session, token,
    async close() { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); },
  };
}
