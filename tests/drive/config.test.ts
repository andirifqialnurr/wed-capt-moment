import { describe, expect, test } from "vitest";
import { driveCheckConfig, safeDriveError } from "../../scripts/lib/google-drive-check";

const env = { GOOGLE_CLIENT_ID: "1234567890-fixture.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "fixture-secret-not-real-0000000", GOOGLE_REDIRECT_URI: "http://localhost:3000/api/admin/drive/callback" };

describe("local OAuth configuration", () => {
  test("accepts the local web callback without database or admin secrets", () => {
    expect(driveCheckConfig(env)).toMatchObject({ origin: "http://localhost:3000", port: 3000, host: "localhost:3000" });
  });
  test.each(["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI"])("rejects missing %s without echoing credentials", key => {
    expect(() => driveCheckConfig({ ...env, [key]: "" })).toThrow();
    try { driveCheckConfig({ ...env, [key]: "" }); }
    catch (error) { expect(String(error)).not.toContain(env.GOOGLE_CLIENT_SECRET); }
  });
  test.each([
    "https://wedding.example.invalid/api/admin/drive/callback",
    "http://192.168.1.10:3000/api/admin/drive/callback",
    "http://localhost/api/admin/drive/callback",
    "http://localhost:443/api/admin/drive/callback",
    "http://localhost:3000/other",
    "http://localhost:3000/api/admin/drive/callback?next=external",
    "http://localhost:3000/api/admin/drive/callback#fragment",
    "http://user:password@localhost:3000/api/admin/drive/callback",
  ])("rejects callback outside the local contract: %s", redirect => {
    expect(() => driveCheckConfig({ ...env, GOOGLE_REDIRECT_URI: redirect })).toThrow();
  });
  test.each(["placeholder-client-secret", "isi_client_secret", " too-many-spaces-in-secret "])("rejects placeholder/whitespace secrets", secret => {
    expect(() => driveCheckConfig({ ...env, GOOGLE_CLIENT_SECRET: secret })).toThrow();
  });
  test("never includes raw provider errors, codes or tokens in public errors", () => {
    const privateValue = "fixture-private-value";
    for (const reason of [new Error(privateValue), { response: { data: { error: privateValue }, config: { client_secret: privateValue } } }, null, undefined]) {
      const safe = safeDriveError(reason);
      expect(`${safe.code} ${safe.message}`).not.toContain(privateValue);
    }
    expect(safeDriveError({ response: { data: { error: "invalid_client" } } }).code).toBe("OAUTH_CLIENT_REJECTED");
    expect(safeDriveError({ response: { data: { error: "invalid_grant" } } }).code).toBe("OAUTH_CODE_REJECTED");
    expect(safeDriveError({ response: { data: { error: { errors: [{ reason: "accessNotConfigured" }] } } } }, "drive").code).toBe("DRIVE_API_DISABLED");
  });
});
