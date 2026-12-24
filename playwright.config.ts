import { defineConfig, devices } from "@playwright/test";
import { newDatabaseName } from "./tests/support/postgres";

const port = 3100;
const baseURL = `http://localhost:${port}`;

// Each worker reads this file again, and has to find the database that the dashboard is served from.
process.env.DASHBOARD_DATABASE ??= newDatabaseName();

export default defineConfig({
  testDir: "tests/browser",
  testMatch: "**/*.test.ts",
  // Tests share one Store and run side by side. One that changes a Staff Member adds its own.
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
    timeout: 30_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    stdout: "pipe",
  },
});
