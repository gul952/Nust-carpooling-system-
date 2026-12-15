import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";
import { content, resetAccounts, signedIn } from "./helpers";

/**
 * The final UX pass, clicked through in a real browser on the test accounts: unread badges on the
 * menu, the live "something changed" banner, Undo for Decline, the written email and Copy email
 * after both accept, the fare after both accept, sort and filter on Matches, and activating a
 * finished draft from wherever the student is.
 */
const SHOTS = process.env.UX_SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};

const db = async <T>(fn: (c: Client) => Promise<T>) => {
  const c = new Client({
    connectionString:
      process.env.E2E_DATABASE_URL ??
      `postgresql://postgres:postgres@127.0.0.1:${process.env.E2E_DB_PORT ?? 55434}/postgres`,
  });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
};
const statusOf = (id: string) =>
  db(
    async (c) =>
      (await c.query(`SELECT status FROM "Match" WHERE id=$1`, [id])).rows[0]?.status,
  );
const origin = (baseURL: string) => ({ Origin: new URL(baseURL).origin });

/** Ask for the menu numbers now instead of waiting for the next minute. */
const poke = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

test.beforeEach(async () => {
  await resetAccounts();
});

test("a waiting request shows a badge on the phone menu, and Decline can be undone", async ({
  browser,
  baseURL,
}) => {
  const rider = await signedIn(browser, baseURL!, "rider1");
  const res = await rider.context.request.post("/api/matches/request", {
    data: { tripId: "tst_rider1_find", otherTripId: "tst_driver1_offer" },
    headers: origin(baseURL!),
  });
  expect(res.status()).toBe(200);
  const matchId = (await res.json()).matchId as string;

  const driver = await signedIn(browser, baseURL!, "driver1", {
    viewport: { width: 390, height: 844 },
  });
  const page = driver.page;
  await page.goto("/dashboard");
  const badge = page.locator(".tabbar").getByTestId("nav-badge-requests");
  await expect(badge).toHaveText(/1/);
  await expect(
    page.locator(".tabbar").getByRole("link", { name: /Requests/ }),
  ).toHaveAccessibleName(/1 waiting for your reply/);
  await shot(page, "1-phone-badge");

  await page.goto("/requests");
  const card = content(page).locator("article").first();
  await card.getByRole("button", { name: "Decline" }).click();
  await expect(card.getByText("Request declined.")).toBeVisible();
  await shot(page, "3-undo-bar");
  await card.getByRole("button", { name: "Undo" }).click();
  await expect(card.getByRole("button", { name: "Accept" })).toBeVisible();
  await page.waitForTimeout(6000);
  expect(await statusOf(matchId)).not.toBe("DECLINED");

  await card.getByRole("button", { name: "Decline" }).click();
  await expect.poll(() => statusOf(matchId), { timeout: 15_000 }).toBe("DECLINED");
  await poke(page);
  await expect(badge).toHaveCount(0);
});

test("a declined request is still sent if the student leaves during the Undo time", async ({
  browser,
  baseURL,
}) => {
  const rider = await signedIn(browser, baseURL!, "rider1");
  const res = await rider.context.request.post("/api/matches/request", {
    data: { tripId: "tst_rider1_find", otherTripId: "tst_driver1_offer" },
    headers: origin(baseURL!),
  });
  const matchId = (await res.json()).matchId as string;
  const driver = await signedIn(browser, baseURL!, "driver1");
  await driver.page.goto("/requests");
  await content(driver.page).getByRole("button", { name: "Decline" }).first().click();
  await driver.page.goto("/dashboard");
  await expect.poll(() => statusOf(matchId), { timeout: 15_000 }).toBe("DECLINED");
});

test("an open Requests page offers to show a new request, and both accepted shows the fare and the contact buttons", async ({
  browser,
  baseURL,
}) => {
  const driver = await signedIn(browser, baseURL!, "driver1");
  await driver.context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = driver.page;
  await page.goto("/requests");
  await expect(page.getByTestId("live-update")).toHaveCount(0);

  const rider = await signedIn(browser, baseURL!, "rider1");
  await rider.context.request.post("/api/matches/request", {
    data: { tripId: "tst_rider1_find", otherTripId: "tst_driver1_offer" },
    headers: origin(baseURL!),
  });
  await page.waitForTimeout(3500);
  await poke(page);
  const banner = page.getByTestId("live-update");
  await expect(banner).toContainText("Your requests have changed");
  // The desktop sidebar carries the same number.
  await expect(page.locator(".stepbar").getByTestId("nav-badge-requests")).toHaveText(
    /1/,
  );
  await shot(page, "7-live-banner");
  await banner.getByRole("button", { name: "Show it" }).click();
  await expect(banner).toHaveCount(0);

  const card = content(page).locator("article").first();
  await card.getByRole("button", { name: "Accept" }).click();
  // Their own press rebuilt the page: no banner for it.
  await page.getByRole("tab", { name: /Confirmed/ }).click();
  const revealed = content(page).locator("article").filter({ hasText: "Bushra Rider" });
  await expect(revealed).toBeVisible();
  await expect(page.getByTestId("live-update")).toHaveCount(0);
  await expect(revealed.getByText("They'd pay:")).toBeVisible();
  await expect(revealed.getByText(/Rs\.? ?350/).first()).toBeVisible();

  const mail = revealed.getByRole("link", { name: "Contact via university email" });
  const href = (await mail.getAttribute("href"))!;
  expect(href).toMatch(/^mailto:rider1@/);
  expect(decodeURIComponent(href)).toContain("Hi Bushra,");
  expect(decodeURIComponent(href)).toContain("pickup point, timing and fare");

  await revealed.getByRole("button", { name: "Copy email" }).click();
  await expect(revealed.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^rider1@/);
  await shot(page, "2-5-revealed-card");

  // The rider sees the driver's fare too.
  await rider.page.goto("/requests");
  await rider.page.getByRole("tab", { name: /Confirmed/ }).click();
  await expect(content(rider.page).getByText("Their fare:")).toBeVisible();
});

test("Matches can be sorted and filtered", async ({ browser, baseURL }) => {
  const { page } = await signedIn(browser, baseURL!, "rider1");
  await page.goto("/matches");
  const controls = content(page).getByRole("group", { name: "Sort and filter matches" });
  await expect(controls).toBeVisible();
  await expect(controls.getByText("Showing 3 of 3")).toBeVisible();
  await shot(page, "6-matches-controls");

  await controls.getByLabel("Show").selectOption("strong");
  await expect(controls.getByText(/Showing [0-2] of 3/)).toBeVisible();
  const scores = (await content(page).locator("article:visible").allInnerTexts()).map(
    (t) => Number(/(\d+)\s*%/.exec(t)?.[1]),
  );
  expect(scores.every((s) => s >= 85)).toBe(true);

  await controls.getByLabel("Show").selectOption("all");
  await controls.getByLabel("Sort by").selectOption("days");
  await expect(controls.getByText("Showing 3 of 3")).toBeVisible();
});

test("a finished draft can be activated from the trips list and from its last step", async ({
  browser,
  baseURL,
}) => {
  await db((c) =>
    c.query(`UPDATE "Trip" SET status='DRAFT' WHERE id='tst_either1_offer'`),
  );
  const { page } = await signedIn(browser, baseURL!, "either1");

  await page.goto("/trips/tst_either1_offer/locations");
  await expect(
    page.getByRole("button", { name: "Save and activate trip" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Save only" })).toBeVisible();
  await shot(page, "4-locations-activate");

  await page.goto("/trips");
  const notice = page.getByTestId("ready-to-activate");
  await expect(notice).toContainText("finished but not live yet");
  await shot(page, "4-trips-ready-notice");
  await notice.getByRole("button", { name: "Activate trip" }).click();
  await expect(notice).toHaveCount(0);
  await expect
    .poll(() =>
      db(
        async (c) =>
          (await c.query(`SELECT status FROM "Trip" WHERE id='tst_either1_offer'`))
            .rows[0].status,
      ),
    )
    .toBe("ACTIVE");
});
