import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testDir: "./tests/responsive",
  timeout: 120_000,
  use: { ...base.use, reducedMotion: "reduce" },
  projects: [
    { name: "responsive-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "responsive-firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "responsive-webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
