import { expect, test, vi } from "vitest";
import { OAuth2Client } from "google-auth-library";
import type { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { GoogleDriveOAuth, DRIVE_SCOPE } from "../../src/server/admin/google";
import { GoogleDriveSecrets } from "../../src/server/admin/secrets";

const config = { clientId: "123456-fixture.apps.googleusercontent.com", clientSecret: "fixture-client-secret-000000", redirectUri: "http://localhost:3300/api/admin/drive/callback", project: "wcm-fixture" };
function oauth(options: { refresh?: boolean; audience?: string; scope?: string; expires?: number; fail?: boolean } = {}) {
  const calls: { url: string; method: string; body: string }[] = [];
  const client = new OAuth2Client({ clientId: config.clientId, clientSecret: config.clientSecret, redirectUri: config.redirectUri, eagerRefreshThresholdMillis: 0, transporterOptions: { fetchImplementation: async (input, init) => {
    const url = String(input);
    calls.push({ url, method: init?.method || "GET", body: String(init?.body || "") });
    let body: unknown;
    let status = 200;
    if (url.startsWith("https://oauth2.googleapis.com/tokeninfo")) body = { aud: options.audience || config.clientId, scope: options.scope || DRIVE_SCOPE, expires_in: options.expires ?? 3600 };
    else if (url.startsWith("https://oauth2.googleapis.com/token")) {
      status = options.fail ? 401 : 200;
      body = options.fail ? { error: "invalid_client", error_description: "fixture-secret-should-not-escape" } : { access_token: "fixture-access", ...(options.refresh === false ? {} : { refresh_token: "fixture-refresh" }), expires_in: 3600, token_type: "Bearer" };
    } else if (url.startsWith("https://www.googleapis.com/drive/v3/about")) body = { storageQuota: { usage: "0" } };
    else throw new Error("Unexpected provider endpoint");
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  } } });
  return { provider: new GoogleDriveOAuth(config, client), client, calls };
}

test("permanent flow uses offline access, PKCE, only drive.file, and an explicit account chooser", async () => {
  const { provider } = oauth();
  try {
    const prepared = await provider.authorize("fixture-state");
    const url = new URL(prepared.url);
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent select_account");
    expect(url.searchParams.get("scope")).toBe(DRIVE_SCOPE);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("include_granted_scopes")).toBe("false");
    expect(prepared.url).not.toContain(prepared.verifier);
    expect(prepared.url).not.toContain(config.clientSecret);
  } finally { provider.dispose(); }
});
test("a verified offline grant returns only refresh credential; SDK credentials are cleared", async () => {
  const { provider, client, calls } = oauth();
  try {
    expect(await provider.exchange("fixture-code", "fixture-verifier")).toEqual({ refreshToken: "fixture-refresh" });
    expect(calls).toHaveLength(3);
    expect(calls[2].method).toBe("GET");
    expect(new URL(calls[2].url).pathname).toBe("/drive/v3/about");
    expect(new URL(calls[2].url).searchParams.get("fields")).toBe("storageQuota(limit,usage)");
    expect(client.credentials).toEqual({});
  } finally { provider.dispose(); }
});
test.each([
  [{ refresh: false }, "DRIVE_REFRESH_MISSING", 1],
  [{ audience: "another-client" }, "DRIVE_SCOPE_REJECTED", 2],
  [{ scope: "openid" }, "DRIVE_SCOPE_REJECTED", 2],
  [{ expires: 0 }, "DRIVE_SCOPE_REJECTED", 2],
  [{ fail: true }, "DRIVE_OAUTH_FAILED", 1],
] as const)("invalid grants do not reach Drive or retain SDK credentials", async (options, code, count) => {
  const { provider, client, calls } = oauth(options);
  try {
    const error = await provider.exchange("fixture-code", "fixture-verifier").catch(error => error);
    expect(error).toMatchObject({ code });
    expect(error.message).not.toContain("fixture-secret-should-not-escape");
    expect(calls).toHaveLength(count);
    expect(client.credentials).toEqual({});
  } finally { provider.dispose(); }
});

const name = "projects/wcm-fixture/secrets/wcm-drive-00000000-0000-4000-8000-000000000001";
function secretClient(fail = false) {
  let payload: Buffer | undefined;
  let decoded: unknown;
  const client = {
    createSecret: vi.fn(async () => { if (fail) throw new Error("fixture-private-secret"); return [{ name }]; }),
    addSecretVersion: vi.fn(async (input: { payload: { data: Buffer } }) => { payload = input.payload.data; decoded = JSON.parse(payload.toString("utf8")); return [{ name: `${name}/versions/1` }]; }),
    deleteSecret: vi.fn(async () => [{}]), close: vi.fn(async () => {}),
  };
  return { client, provider: new GoogleDriveSecrets(config.project, client as unknown as SecretManagerServiceClient), state: () => ({ payload, decoded }) };
}
test("secret manager stores refresh credential only and returns a version reference", async () => {
  const { client, provider, state } = secretClient();
  expect(await provider.write(name, "fixture-refresh-only")).toBe(`${name}/versions/1`);
  expect(state().decoded).toEqual({ refreshToken: "fixture-refresh-only" });
  expect(state().payload?.every(byte => byte === 0)).toBe(true);
  expect(client.createSecret).toHaveBeenCalledWith(expect.objectContaining({ parent: "projects/wcm-fixture" }), expect.objectContaining({ retry: null }));
  await provider.close();
  expect(client.close).toHaveBeenCalled();
});
test("canonical project-number responses retain the configured project-ID reference", async () => {
  const { provider, client } = secretClient();
  const canonical = name.replace("projects/wcm-fixture/", "projects/123456789012/");
  client.createSecret.mockResolvedValueOnce([{ name: canonical }]);
  client.addSecretVersion.mockResolvedValueOnce([{ name: `${canonical}/versions/7` }]);
  expect(await provider.write(name, "fixture-refresh-only")).toBe(`${name}/versions/7`);
  await provider.close();
});
test("a mismatched project-name response does not redirect the stored reference", async () => {
  const { provider, client } = secretClient();
  client.createSecret.mockResolvedValueOnce([{ name: name.replace("wcm-fixture", "another-project") }]);
  await expect(provider.write(name, "fixture-refresh-only")).rejects.toMatchObject({ code: "DRIVE_SECRET_FAILED" });
  expect(client.addSecretVersion).not.toHaveBeenCalled();
  await provider.close();
});
test("cloud errors are bounded and do not return credential data", async () => {
  const { provider, client } = secretClient(true);
  await expect(provider.write(name, "fixture-refresh-only")).rejects.toMatchObject({ code: "DRIVE_SECRET_FAILED" });
  expect(client.addSecretVersion).not.toHaveBeenCalled();
  await provider.close();
});
test.each(["projects/another-project/secrets/wcm-drive-00000000-0000-4000-8000-000000000001", `${name}/versions/1`, "https://external.invalid/secret"])("does not operate on arbitrary secret references", async ref => {
  const { provider, client } = secretClient();
  await expect(provider.remove(ref)).rejects.toMatchObject({ code: "DRIVE_SECRET_FAILED" });
  expect(client.deleteSecret).not.toHaveBeenCalled();
  await provider.close();
});
test("secret deletion is idempotent after a provider NOT_FOUND response", async () => {
  const { provider, client } = secretClient();
  client.deleteSecret.mockRejectedValueOnce({ code: 5 });
  await provider.remove(name);
  expect(client.deleteSecret).toHaveBeenCalledTimes(1);
  await provider.close();
});
