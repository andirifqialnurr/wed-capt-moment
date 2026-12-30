import { expect, test } from "vitest";
import { OAuth2Client } from "google-auth-library";
import { DRIVE_ABOUT_URL, DRIVE_FILE_SCOPE, GoogleDriveCheck, driveCheckConfig } from "../../scripts/lib/google-drive-check";

const config = driveCheckConfig({ GOOGLE_CLIENT_ID: "1234567890-fixture.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "fixture-secret-not-real-0000000", GOOGLE_REDIRECT_URI: "http://localhost:3000/api/admin/drive/callback" });

type Fixture = { scopes?: string; aud?: string; tokenStatus?: number; aboutStatus?: number; aboutBody?: unknown };
function fixture(options: Fixture = {}) {
  const calls: { url: string; method: string; body: string; authorization: string | null; signal?: AbortSignal | null }[] = [];
  const fetchImplementation: typeof fetch = async (input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    calls.push({ url, method: init?.method || "GET", body: String(init?.body || ""), authorization: headers.get("authorization"), signal: init?.signal });
    let data: unknown;
    let status = 200;
    if (url.startsWith("https://oauth2.googleapis.com/tokeninfo")) data = { aud: options.aud || config.clientId, scope: options.scopes ?? DRIVE_FILE_SCOPE, expires_in: 3600 };
    else if (url.startsWith("https://oauth2.googleapis.com/token")) {
      status = options.tokenStatus || 200;
      data = status === 200 ? { access_token: "fixture-access-token", refresh_token: "fixture-refresh-token", token_type: "Bearer", expires_in: 3600 } : { error: "invalid_client", error_description: "fixture-private-value" };
    } else if (url.startsWith(DRIVE_ABOUT_URL)) {
      status = options.aboutStatus || 200;
      data = options.aboutBody ?? { storageQuota: { usage: "0", limit: "1000" } };
    } else throw new Error("Unexpected external endpoint");
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  };
  const sdk = new OAuth2Client({ clientId: config.clientId, clientSecret: config.clientSecret, redirectUri: config.redirectUri, eagerRefreshThresholdMillis: 0, transporterOptions: { fetchImplementation } });
  return { provider: new GoogleDriveCheck(config, sdk), sdk, calls };
}

test("official SDK generates PKCE and requests only drive.file without offline access", async () => {
  const { provider, calls } = fixture();
  try {
    const prepared = await provider.authorize("fixture-state");
    const url = new URL(prepared.url);
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("scope")).toBe(DRIVE_FILE_SCOPE);
    expect(url.searchParams.get("access_type")).toBe("online");
    expect(url.searchParams.get("include_granted_scopes")).toBe("false");
    expect(url.searchParams.get("state")).toBe("fixture-state");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBeTruthy();
    expect(url.searchParams.get("redirect_uri")).toBe(config.redirectUri);
    expect(prepared.verifier.length).toBeGreaterThanOrEqual(43);
    expect(prepared.url).not.toContain(config.clientSecret);
    expect(prepared.url).not.toContain(prepared.verifier);
    expect(calls).toHaveLength(0);
  } finally { provider.dispose(); }
});

test("code exchange and token info use the SDK; the sole Drive operation is a quota GET", async () => {
  const { provider, sdk, calls } = fixture();
  try {
    await provider.check("fixture-authorization-code", "fixture-pkce-verifier");
    expect(calls).toHaveLength(3);
    const exchange = new URLSearchParams(calls[0].body);
    expect(exchange.get("code")).toBe("fixture-authorization-code");
    expect(exchange.get("code_verifier")).toBe("fixture-pkce-verifier");
    expect(exchange.get("client_secret")).toBe(config.clientSecret);
    expect(calls[1].authorization).toBe("Bearer fixture-access-token");
    const api = new URL(calls[2].url);
    expect(api.origin + api.pathname).toBe(DRIVE_ABOUT_URL);
    expect(api.searchParams.get("fields")).toBe("storageQuota(limit,usage)");
    expect(calls[2].method).toBe("GET");
    expect(calls[2].authorization).toBe("Bearer fixture-access-token");
    expect(sdk.credentials).toEqual({});
    expect(calls.every(call => !call.url.includes("fixture-access-token"))).toBe(true);
    expect(calls.some(call => /\/files|\/permissions/.test(new URL(call.url).pathname))).toBe(false);
  } finally {
    provider.dispose();
    expect(calls.every(call => call.signal?.aborted)).toBe(true);
  }
});

test.each([
  [{ scopes: "https://www.googleapis.com/auth/drive.readonly" }, "DRIVE_SCOPE_MISSING"],
  [{ aud: "different-client" }, "OAUTH_TOKEN_INVALID"],
] as const)("wrong scope/audience prevents access to Drive", async (options, code) => {
  const { provider, sdk, calls } = fixture(options);
  try {
    await expect(provider.check("fixture-code", "fixture-verifier")).rejects.toMatchObject({ code });
    expect(calls).toHaveLength(2);
    expect(sdk.credentials).toEqual({});
  } finally { provider.dispose(); }
});

test("invalid client credentials are reported without retrying or exposing provider data", async () => {
  const { provider, sdk, calls } = fixture({ tokenStatus: 401 });
  try {
    await expect(provider.check("fixture-code", "fixture-verifier")).rejects.toMatchObject({ code: "OAUTH_CLIENT_REJECTED" });
    expect(calls).toHaveLength(1);
    expect(sdk.credentials).toEqual({});
  } finally { provider.dispose(); }
});

test.each([
  [{ aboutStatus: 403, aboutBody: { error: { errors: [{ reason: "accessNotConfigured" }] } } }, "DRIVE_API_DISABLED"],
  [{ aboutStatus: 403, aboutBody: { error: { message: "fixture-private-value" } } }, "DRIVE_CHECK_FAILED"],
  [{ aboutBody: {} }, "DRIVE_RESPONSE_INVALID"],
] as const)("Drive failure clears credentials and returns a bounded diagnostic", async (options, code) => {
  const { provider, sdk } = fixture(options);
  try {
    await expect(provider.check("fixture-code", "fixture-verifier")).rejects.toMatchObject({ code });
    expect(sdk.credentials).toEqual({});
  } finally { provider.dispose(); }
});
