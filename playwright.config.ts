import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/browser",
  testMatch: "**/*.test.ts",
  // Tests only sign in and look, so they can share one Store and run side by side.
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  timeout: 15_000,
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  webServer: {
    command: "pnpm exec tsx tests/support/serve-dashboard.ts",
    env: { PORT: String(port), BETTER_AUTH_URL: baseURL },
    url: `${baseURL}/sign-in`,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    stdout: "pipe",
  },
});
