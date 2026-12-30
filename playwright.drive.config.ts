import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/drive-browser",
  timeout: 30000,
  workers: 3,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report/drive" }]],
  use: { trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "drive-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "drive-firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "drive-webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
