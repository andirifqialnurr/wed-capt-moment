import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_ADMIN_PORT || 3030);
export default defineConfig({
  testDir: "./tests/admin-browser",
  timeout: 60000,
  workers: 3,
  outputDir: "test-results/admin",
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report/admin" }]],
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: { command: `bun --bun next start --hostname 127.0.0.1 --port ${port}`, url: `http://127.0.0.1:${port}`, reuseExistingServer: false, timeout: 60000, env: { ...process.env, SUPABASE_URL: "", SUPABASE_PUBLISHABLE_KEY: "" } },
  projects: [
    { name: "admin-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "admin-firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "admin-webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
