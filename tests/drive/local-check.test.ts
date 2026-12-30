import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createServer as netServer } from "node:net";
import { createServer as httpServer } from "node:http";
import { driveCheckConfig, type DriveCheckProvider } from "../../scripts/lib/google-drive-check";
import { startLocalDriveCheck } from "../../scripts/lib/local-drive-check";

let tool: Awaited<ReturnType<typeof startLocalDriveCheck>> | undefined;
let provider: DriveCheckProvider;
let config: ReturnType<typeof driveCheckConfig>;

beforeEach(async () => {
  const port = await new Promise<number>(resolve => {
    const socket = netServer();
    socket.listen(0, "127.0.0.1", () => {
      const address = socket.address();
      const port = address && typeof address === "object" ? address.port : 0;
      socket.close(() => resolve(port));
    });
  });
  config = driveCheckConfig({ GOOGLE_CLIENT_ID: "1234567890-fixture.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "fixture-secret-not-real-0000000", GOOGLE_REDIRECT_URI: `http://127.0.0.1:${port}/api/admin/drive/callback` });
  provider = {
    authorize: vi.fn(async state => ({ url: `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`, verifier: "fixture-verifier" })),
    check: vi.fn(async () => {}), dispose: vi.fn(),
  };
});
afterEach(async () => { await tool?.close(); tool = undefined; });

async function begin() {
  tool = await startLocalDriveCheck(config, provider);
  const response = await fetch(tool.startUrl, { redirect: "manual" });
  expect(response.status).toBe(302);
  const redirect = new URL(response.headers.get("location")!);
  const state = redirect.searchParams.get("state")!;
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  return { response, state, cookie };
}
function callback(state: string, fields = { code: "fixture-code" } as Record<string, string>) {
  const url = new URL(config.redirectUri);
  url.search = new URLSearchParams({ state, ...fields }).toString();
  return url;
}

test("local entry needs the one-use terminal link, never displays credentials", async () => {
  tool = await startLocalDriveCheck(config, provider);
  const root = await fetch(config.origin);
  expect(root.status).toBe(200);
  expect(root.headers.get("cache-control")).toBe("private, no-store");
  expect(root.headers.get("access-control-allow-origin")).toBeNull();
  expect(await root.text()).not.toContain(config.clientSecret);
  expect((await fetch(`${config.origin}/drive-check/guessed-link`)).status).toBe(404);
  expect((await fetch(tool.startUrl, { method: "POST" })).status).toBe(405);
  const first = await fetch(tool.startUrl, { redirect: "manual" });
  expect(first.status).toBe(302);
  expect(first.headers.get("set-cookie")).toContain("HttpOnly");
  expect(first.headers.get("set-cookie")).toContain("SameSite=Lax");
  expect(first.headers.get("referrer-policy")).toBe("no-referrer");
  expect((await fetch(tool.startUrl, { redirect: "manual" })).status).toBe(409);
  expect(provider.authorize).toHaveBeenCalledTimes(1);
  expect(provider.check).not.toHaveBeenCalled();
});

test.each(["missing-cookie", "wrong-state", "duplicate-state", "duplicate-cookie", "duplicate-code", "code-and-error", "code-and-empty-error"])("rejects %s without consuming the valid authorization", async kind => {
  const { state, cookie } = await begin();
  const url = callback(kind === "wrong-state" ? "invalid-state" : state);
  if (kind === "duplicate-state") url.searchParams.append("state", state);
  if (kind === "duplicate-code") url.searchParams.append("code", "another-code");
  if (kind === "code-and-error") url.searchParams.set("error", "access_denied");
  if (kind === "code-and-empty-error") url.searchParams.set("error", "");
  const headers: Record<string, string> = kind === "missing-cookie" ? {} : { Cookie: kind === "duplicate-cookie" ? `${cookie}; ${cookie}` : cookie };
  const invalid = await fetch(url, { redirect: "manual", headers });
  expect(invalid.status).toBe(400);
  expect(provider.check).not.toHaveBeenCalled();
  const valid = await fetch(callback(state), { redirect: "manual", headers: { Cookie: cookie } });
  expect(valid.status).toBe(303);
  expect(provider.check).toHaveBeenCalledExactlyOnceWith("fixture-code", "fixture-verifier");
});

test("success redirects to a clean receipt, exposes no OAuth fields, and stops the server", async () => {
  const { state, cookie } = await begin();
  const response = await fetch(callback(state), { redirect: "manual", headers: { Cookie: cookie } });
  expect(response.status).toBe(303);
  const location = response.headers.get("location")!;
  expect(new URL(location).search).toBe("");
  expect(location).not.toContain(state);
  expect(location).not.toContain("fixture-code");
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  const receipt = await fetch(location);
  const text = await receipt.text();
  expect(text).toContain("DRIVE_CHECK_OK");
  expect(text).toContain("Tidak ada file/folder yang dibuat atau diubah.");
  expect(text).not.toContain(config.clientSecret);
  expect(text).not.toContain(state);
  expect(text).not.toContain("fixture-code");
  expect(await tool!.finished).toMatchObject({ ok: true, code: "DRIVE_CHECK_OK" });
  expect(provider.dispose).toHaveBeenCalled();
  await expect(fetch(config.origin)).rejects.toThrow();
});

test("concurrent callbacks exchange one code at most once", async () => {
  let release!: () => void;
  provider.check = vi.fn(() => new Promise<void>(resolve => { release = resolve; }));
  const { state, cookie } = await begin();
  const first = fetch(callback(state), { redirect: "manual", headers: { Cookie: cookie } });
  await expect.poll(() => vi.mocked(provider.check).mock.calls.length).toBe(1);
  const duplicate = await fetch(callback(state), { redirect: "manual", headers: { Cookie: cookie } });
  expect(duplicate.status).toBe(409);
  release();
  expect((await first).status).toBe(303);
  expect(provider.check).toHaveBeenCalledTimes(1);
});

test("declining Google consent performs no token exchange or Drive request", async () => {
  const { state, cookie } = await begin();
  const response = await fetch(callback(state, { error: "access_denied", error_description: "fixture-private-value" }), { redirect: "manual", headers: { Cookie: cookie } });
  const receipt = await fetch(response.headers.get("location")!);
  const text = await receipt.text();
  expect(text).toContain("CONSENT_DECLINED");
  expect(text).not.toContain("fixture-private-value");
  expect(provider.check).not.toHaveBeenCalled();
  expect(await tool!.finished).toMatchObject({ ok: false, code: "CONSENT_DECLINED" });
});

test("provider exceptions are sanitized and never rendered as a successful connection", async () => {
  provider.check = vi.fn(async () => { throw new Error(`${config.clientSecret} fixture-private-token`); });
  const { state, cookie } = await begin();
  const response = await fetch(callback(state), { redirect: "manual", headers: { Cookie: cookie } });
  const text = await (await fetch(response.headers.get("location")!)).text();
  expect(text).toContain("OAUTH_CHECK_FAILED");
  expect(text).not.toContain("DRIVE_CHECK_OK");
  expect(text).not.toContain(config.clientSecret);
  expect(text).not.toContain("fixture-private-token");
  expect(await tool!.finished).toMatchObject({ ok: false });
});

test("Host mismatch cannot start or complete authorization", async () => {
  tool = await startLocalDriveCheck(config, provider);
  const result = await fetch(tool.startUrl, { redirect: "manual", headers: { Host: "external.invalid" } });
  expect(result.status).toBe(421);
  expect(provider.authorize).not.toHaveBeenCalled();
});

test("an occupied callback port is not reused or terminated", async () => {
  const owner = httpServer((_, response) => response.end("existing-server"));
  await new Promise<void>(resolve => owner.listen(config.port, "127.0.0.1", resolve));
  try {
    await expect(startLocalDriveCheck(config, provider)).rejects.toMatchObject({ code: "CALLBACK_PORT_UNAVAILABLE" });
    expect(await (await fetch(config.origin)).text()).toBe("existing-server");
    expect(provider.dispose).toHaveBeenCalled();
  } finally { await new Promise<void>(resolve => owner.close(() => resolve())); }
});

test("timeout stops the tool and clears the temporary authorization", async () => {
  tool = await startLocalDriveCheck(config, provider, { lifetimeMs: 100 });
  expect(await tool.finished).toMatchObject({ ok: false, code: "CHECK_EXPIRED" });
  expect(provider.check).not.toHaveBeenCalled();
  expect(provider.dispose).toHaveBeenCalled();
});

test("authorization cannot redirect to a non-Google endpoint", async () => {
  provider.authorize = vi.fn(async () => ({ url: "https://external.invalid/authorize", verifier: "fixture-verifier" }));
  tool = await startLocalDriveCheck(config, provider);
  const response = await fetch(tool.startUrl, { redirect: "manual" });
  expect(response.status).toBe(303);
  const receipt = await (await fetch(response.headers.get("location")!)).text();
  expect(receipt).toContain("OAUTH_URL_INVALID");
  expect(provider.check).not.toHaveBeenCalled();
  expect(await tool.finished).toMatchObject({ ok: false });
});

test("stop while preparing authorization does not publish a late error or redirect", async () => {
  let reject!: (error: Error) => void;
  provider.authorize = vi.fn(() => new Promise<{ url: string; verifier: string }>((_, fail) => { reject = fail; }));
  tool = await startLocalDriveCheck(config, provider);
  const pending = fetch(tool.startUrl, { redirect: "manual" }).catch(() => undefined);
  await expect.poll(() => vi.mocked(provider.authorize).mock.calls.length).toBe(1);
  await tool.close();
  reject(new Error(config.clientSecret));
  await pending;
  expect(await tool.finished).toMatchObject({ ok: false, code: "CANCELLED" });
  expect(provider.check).not.toHaveBeenCalled();
});

test("manual stop during an unfinished check cannot publish success later", async () => {
  let release!: () => void;
  provider.check = vi.fn(() => new Promise<void>(resolve => { release = resolve; }));
  const { state, cookie } = await begin();
  const pending = fetch(callback(state), { redirect: "manual", headers: { Cookie: cookie } }).catch(() => undefined);
  await expect.poll(() => vi.mocked(provider.check).mock.calls.length).toBe(1);
  await tool!.close();
  release();
  await pending;
  expect(await tool!.finished).toMatchObject({ ok: false, code: "CANCELLED" });
});
