import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/** The test accounts from docs/test-accounts/seed.sql (see docs/TESTING.md for who is who). */
export const PASSWORD = "Test-Carpool-2026!";
export const DOMAIN = "carpool-test.seecs.edu.pk";
export const email = (local: string) => `${local}@${DOMAIN}`;

const databaseUrl =
  process.env.E2E_DATABASE_URL ??
  `postgresql://postgres:postgres@127.0.0.1:${process.env.E2E_DB_PORT ?? 55434}/postgres`;
const sql = (file: string) =>
  readFileSync(path.resolve(__dirname, "../docs/test-accounts", file), "utf8");

/** Puts every test account back exactly as seed.sql creates it (requests, trips and settings included). */
export async function resetAccounts() {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const client = new Client({ connectionString: databaseUrl });
    try {
      await client.connect();
      await client.query(sql("cleanup.sql"));
      await client.query(sql("seed.sql"));
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    } finally {
      await client.end().catch(() => undefined);
    }
  }
  throw lastError;
}

export type Person = { context: BrowserContext; page: Page };

/**
 * A browser window for one test account, already logged in through the same API the form uses.
 * Animation is off unless asked for, so pages open at once and there is no map to wait for.
 */
export async function signedIn(
  browser: Browser,
  baseURL: string,
  local: string,
  options: {
    motion?: "on" | "off";
    viewport?: { width: number; height: number };
    /** Let the first-visit guided tour appear. Off by default so it does not cover other tests. */
    tour?: boolean;
  } = {},
): Promise<Person> {
  const context = await browser.newContext({
    baseURL,
    viewport: options.viewport ?? { width: 1440, height: 900 },
  });
  const motion = options.motion ?? "off";
  await context.addInitScript((m) => {
    try {
      localStorage.setItem("nc-motion", m);
    } catch {
      /* private mode: the page falls back to its default */
    }
  }, motion);
  const res = await context.request.post("/api/auth/login", {
    data: { email: email(local), password: PASSWORD },
    headers: { Origin: new URL(baseURL).origin },
  });
  expect(res.ok(), `log in as ${local}`).toBe(true);
  if (!options.tour) {
    // Mark the tour as already seen for this account, the same way the site remembers it.
    const me = await context.request.get("/api/auth/me");
    const { student } = (await me.json()) as { student: { id: string } };
    await context.addInitScript((id) => {
      try {
        localStorage.setItem(`nc-tour-done:${id}`, "1");
      } catch {
        /* private mode */
      }
    }, student.id);
  }
  return { context, page: await context.newPage() };
}

/** The visible page content (earlier pages stay in the document, hidden, while you navigate). */
export const content = (page: Page) => page.locator("main:visible");

/** "Request match" on the card whose text contains `text` (cards are anonymous: seats, area, times). */
export async function requestCard(page: Page, text: string | RegExp) {
  const card = content(page).locator("article").filter({ hasText: text });
  await card.getByRole("button", { name: "Request match" }).click();
  await expect(card.getByText("Request in progress")).toBeVisible();
}
