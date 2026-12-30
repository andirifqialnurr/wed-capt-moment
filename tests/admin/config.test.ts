import { expect, test } from "vitest";
import { adminConfig, driveConfig, pkceCookieName } from "../../src/server/admin/config";

const env = { BACKEND_ENV: "local", APP_ORIGIN: "http://localhost:3300", DATABASE_URL: "postgres://fixture:fixture@127.0.0.1:5432/fixture", SUPABASE_URL: "https://fixture.supabase.co", SUPABASE_PUBLISHABLE_KEY: `sb_publishable_${"a".repeat(24)}`, GOOGLE_CLIENT_ID: "123456-fixture.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "fixture-only-client-secret-000000", GOOGLE_REDIRECT_URI: "http://localhost:3300/api/admin/drive/callback", GOOGLE_SECRET_MANAGER_PROJECT_ID: "wcm-fixture" };

test("admin configuration is separate from guests and does not require a service-role key", () => {
  const config = adminConfig(env);
  expect(config.cookieName).toBe("wcm-admin-auth");
  expect(config.secure).toBe(false);
  expect(driveConfig(config, env).redirectUri).toBe(env.GOOGLE_REDIRECT_URI);
  expect(pkceCookieName("fixture", false)).toBe("wcm-drive-fixture");
});
test("production cookies are host-only Secure and database TLS is required", () => {
  const production = { ...env, BACKEND_ENV: "production", APP_ORIGIN: "https://event.example", DATABASE_URL: "postgres://fixture:fixture@db.example/fixture?sslmode=verify-full", GOOGLE_REDIRECT_URI: "https://event.example/api/admin/drive/callback" };
  const config = adminConfig(production);
  expect(config.cookieName).toBe("__Host-wcm-admin-auth");
  expect(config.secure).toBe(true);
  expect(pkceCookieName("fixture", true)).toBe("__Host-wcm-drive-fixture");
  expect(driveConfig(config, production)).toMatchObject({ redirectUri: production.GOOGLE_REDIRECT_URI });
  expect(() => adminConfig({ ...production, DATABASE_URL: "postgres://fixture:fixture@db.example/fixture" })).toThrow();
});
test.each([
  { SUPABASE_URL: "http://external.invalid" },
  { SUPABASE_URL: "https://fixture.supabase.co/path" },
  { SUPABASE_URL: "https://fixture.supabase.co?unsafe=1" },
  { SUPABASE_URL: "https://user:private@fixture.supabase.co" },
  { SUPABASE_PUBLISHABLE_KEY: "sb_secret_fixture-do-not-use" },
  { SUPABASE_PUBLISHABLE_KEY: "" },
  { DATABASE_URL: "" },
])("invalid admin configuration fails closed without echoing it", override => {
  expect(() => adminConfig({ ...env, ...override })).toThrowError(expect.objectContaining({ code: "ADMIN_UNAVAILABLE" }));
});
test.each([
  { GOOGLE_REDIRECT_URI: "http://localhost:3300/another-callback" },
  { GOOGLE_REDIRECT_URI: "http://127.0.0.1:3300/api/admin/drive/callback" },
  { GOOGLE_CLIENT_ID: "incorrect" },
  { GOOGLE_CLIENT_SECRET: "placeholder-do-not-use" },
  { GOOGLE_SECRET_MANAGER_PROJECT_ID: "../../another-project" },
  { GOOGLE_SECRET_MANAGER_PROJECT_ID: "" },
])("OAuth/secret manager configuration must be exact", override => {
  expect(() => driveConfig(adminConfig(env), { ...env, ...override })).toThrowError(expect.objectContaining({ code: "DRIVE_UNAVAILABLE" }));
});
