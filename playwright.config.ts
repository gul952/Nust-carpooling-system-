import { defineConfig } from "@playwright/test";

/**
 * Browser tests (npm run e2e). By default Playwright starts scripts/e2e-server.mts, which builds the
 * site and runs it against a throw-away in-memory database loaded with the test accounts from
 * docs/test-accounts/seed.sql. Set E2E_BASE_URL (and E2E_DATABASE_URL) to run against a server you
 * already started instead. See e2e/README.md.
 */
const PORT = Number(process.env.E2E_PORT ?? 3210);
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // The tests share one database and change it, so they run one at a time, in file order.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      // Use an installed Chrome instead of Playwright's download (PW_CHROME_PATH), and allow running
      // as root in a container (PW_NO_SANDBOX=1). Neither is needed on a normal machine or on GitHub.
      executablePath: process.env.PW_CHROME_PATH || undefined,
      args: process.env.PW_NO_SANDBOX ? ["--no-sandbox"] : [],
    },
  },
  webServer: external
    ? undefined
    : {
        command: "npx tsx scripts/e2e-server.mts",
        url: `http://localhost:${PORT}/login`,
        reuseExistingServer: !process.env.CI,
        timeout: 900_000,
        stdout: "pipe",
        stderr: "pipe",
      },
});
