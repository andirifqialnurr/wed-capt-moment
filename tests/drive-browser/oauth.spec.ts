import { test, expect } from "@playwright/test";
import { createServer } from "node:net";
import { driveCheckConfig, type DriveCheckProvider } from "../../scripts/lib/google-drive-check";
import { startLocalDriveCheck } from "../../scripts/lib/local-drive-check";

test("browser returns from mocked Google with the bound cookie and shows only a clean receipt", async ({ page }) => {
  const port = await new Promise<number>(resolve => {
    const socket = createServer();
    socket.listen(0, "127.0.0.1", () => {
      const address = socket.address();
      const port = address && typeof address === "object" ? address.port : 0;
      socket.close(() => resolve(port));
    });
  });
  const config = driveCheckConfig({ GOOGLE_CLIENT_ID: "1234567890-fixture.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "fixture-secret-not-real-0000000", GOOGLE_REDIRECT_URI: `http://localhost:${port}/api/admin/drive/callback` });
  let calls = 0;
  let mockedGoogle = false;
  let authorizationUrl = "";
  const provider: DriveCheckProvider = {
    authorize: async state => ({ url: `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`, verifier: "fixture-verifier" }),
    check: async (code, verifier) => { expect(code).toBe("fixture-google-code"); expect(verifier).toBe("fixture-verifier"); calls++; },
    dispose: () => {},
  };
  const tool = await startLocalDriveCheck(config, provider);
  try {
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (route.request().url() === tool.startUrl) {
        // Playwright does not re-route redirected requests; pause before the mocked Google navigation.
        const response = await route.fetch({ maxRedirects: 0 });
        expect(response.status()).toBe(302);
        authorizationUrl = response.headers()["location"];
        return route.fulfill({ status: 200, headers: { "Content-Type": "text/plain", "Set-Cookie": response.headers()["set-cookie"] }, body: "OAuth browser fixture. No real Google login." });
      }
      if (url.origin === config.origin) return route.continue();
      if (url.origin === "https://accounts.google.com" && url.pathname === "/o/oauth2/v2/auth") {
        mockedGoogle = true;
        const callback = new URL(config.redirectUri);
        callback.search = new URLSearchParams({ state: url.searchParams.get("state")!, code: "fixture-google-code" }).toString();
        const href = callback.toString().replaceAll("&", "&amp;").replaceAll('"', "&quot;");
        return route.fulfill({ status: 200, contentType: "text/html", body: `<html lang="en"><body><p>OAuth test fixture. No real Google login.</p><a href="${href}">Continue OAuth fixture</a></body></html>` });
      }
      return route.abort();
    });
    await page.goto(tool.startUrl);
    expect(authorizationUrl).toBeTruthy();
    await page.goto(authorizationUrl);
    await page.getByRole("link", { name: "Continue OAuth fixture", exact: true }).click();
    await expect(page).toHaveURL(/\/drive-check\/result\/[A-Za-z0-9_-]+$/);
    await expect(page.locator("body")).toContainText("DRIVE_CHECK_OK");
    await expect(page.locator("body")).not.toContainText(config.clientSecret);
    expect(page.url()).not.toContain("fixture-google-code");
    expect(mockedGoogle).toBe(true);
    expect(calls).toBe(1);
    expect((await tool.finished).ok).toBe(true);
  } finally { await tool.close(); }
});
