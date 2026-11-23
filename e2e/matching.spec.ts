import { expect, test, type Page } from "@playwright/test";
import { content, email, requestCard, resetAccounts, signedIn } from "./helpers";

/**
 * The matching logic, seen the way a student sees it. Expected results come from docs/TESTING.md
 * (and are checked against the engine itself in tests/integration/test-accounts.test.ts).
 */
test.beforeEach(resetAccounts);

// Only cards that are on screen: a tab that is not selected keeps its cards in the page, hidden.
const cards = (page: Page) => content(page).locator("article:visible");

test.describe("what each account sees on Matches", () => {
  test("Bushra (rider1) sees three suggested matches (two strong, one good), all anonymous", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "rider1");
    await page.goto("/matches");
    await expect(cards(page)).toHaveCount(3);
    // Gul and Aisha cover both of her trips (strong). Iqra only drives in the morning, so hers is
    // a good match rather than a strong one.
    await expect(content(page).getByText(/^Strong match,/)).toHaveCount(2);
    await expect(content(page).getByText(/^Good match,/)).toHaveCount(1);
    for (const card of await cards(page).all()) {
      await expect(card.getByText("NUST student")).toBeVisible();
    }
    // Nobody is named before both accept.
    const text = await content(page).innerText();
    for (const name of ["Aisha", "Gul", "Iqra", email("driver1")]) {
      expect(text).not.toContain(name);
    }
    await context.close();
  });

  test("Aisha (driver1) sees two suggested and one other student", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1");
    await page.goto("/matches");
    await expect(page.getByRole("tab", { name: /Suggested for you/ })).toContainText("2");
    await expect(
      page.getByRole("tab", { name: /Other students who could work/ }),
    ).toContainText("1");
    await expect(cards(page)).toHaveCount(2);
    await page.getByRole("tab", { name: /Other students who could work/ }).click();
    await expect(cards(page)).toHaveCount(1);
    await expect(
      cards(page)
        .first()
        .getByText(/^Fair match,/),
    ).toBeVisible();
    await context.close();
  });

  for (const [local, why] of [
    ["rider2", "their times do not overlap"],
    ["rider3", "they live too far from every driver"],
    ["rider4", "their fare range does not overlap"],
    ["event3", "the day is different"],
    ["paused", "their availability is off"],
  ] as const) {
    test(`${local} sees nothing because ${why}`, async ({ browser, baseURL }) => {
      const { context, page } = await signedIn(browser, baseURL!, local);
      await page.goto("/matches");
      await expect(content(page).getByText("No matches yet.")).toBeVisible();
      await expect(cards(page)).toHaveCount(0);
      await context.close();
    });
  }

  test("men and women only see each other's own group (gender is a hard rule)", async ({
    browser,
    baseURL,
  }) => {
    const male = await signedIn(browser, baseURL!, "rider5");
    await male.page.goto("/matches");
    await expect(cards(male.page)).toHaveCount(1);
    const female = await signedIn(browser, baseURL!, "driver3");
    await female.page.goto("/matches");
    await expect(cards(female.page)).toHaveCount(1);
    await male.context.close();
    await female.context.close();
  });

  test("the event pair finds each other and names the event", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "event2");
    await page.goto("/matches");
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page).first()).toContainText("Career Fair");
    await context.close();
  });
});

test.describe("asking, answering and withdrawing", () => {
  test("one request and one accept make a confirmed carpool; both then see each other", async ({
    browser,
    baseURL,
  }) => {
    const rider = await signedIn(browser, baseURL!, "rider1");
    const driver = await signedIn(browser, baseURL!, "driver1");

    await rider.page.goto("/matches");
    await requestCard(rider.page, "3 seats available"); // Aisha's is the only 3-seat ride

    await driver.page.goto("/requests");
    await expect(driver.page.getByRole("tab", { name: /Incoming/ })).toContainText("1");
    const incoming = cards(driver.page).first();
    await expect(incoming.getByText("NUST student")).toBeVisible(); // still anonymous
    await expect(incoming.getByRole("button", { name: "Accept" })).toBeVisible();
    await expect(incoming.getByRole("button", { name: "Decline" })).toBeVisible();
    await expect(
      incoming.getByRole("button", { name: "Withdraw request" }),
    ).toBeVisible();
    await incoming.getByRole("button", { name: "Accept" }).click();

    await driver.page.getByRole("tab", { name: /Confirmed/ }).click();
    await expect(
      content(driver.page).getByRole("heading", { name: "Bushra Rider" }),
    ).toBeVisible();
    await expect(content(driver.page).getByText(email("rider1")).first()).toBeVisible();

    await rider.page.goto("/requests");
    await rider.page.getByRole("tab", { name: /Confirmed/ }).click();
    await expect(
      content(rider.page).getByRole("heading", { name: "Aisha Driver" }),
    ).toBeVisible();
    await expect(content(rider.page).getByText(email("driver1")).first()).toBeVisible();

    // Leaving the carpool tells the other side and the pair disappears for both.
    rider.page.once("dialog", (d) => d.accept());
    await content(rider.page).getByRole("button", { name: "Cancel match" }).click();
    await expect(
      content(rider.page).getByRole("heading", { name: "Aisha Driver" }),
    ).toHaveCount(0);
    await driver.page.goto("/requests");
    await driver.page.getByRole("tab", { name: /Confirmed/ }).click();
    await expect(
      content(driver.page).getByRole("heading", { name: "Bushra Rider" }),
    ).toHaveCount(0);

    await rider.context.close();
    await driver.context.close();
  });

  test("Withdraw is available to both the sender and the receiver; Decline only to the receiver", async ({
    browser,
    baseURL,
  }) => {
    const rider = await signedIn(browser, baseURL!, "rider1");
    const driver = await signedIn(browser, baseURL!, "driver1");
    await rider.page.goto("/matches");
    await requestCard(rider.page, "3 seats available");

    await rider.page.goto("/requests");
    await rider.page.getByRole("tab", { name: /Sent/ }).click();
    const sent = cards(rider.page).first();
    await expect(sent.getByRole("button", { name: "Withdraw request" })).toBeVisible();
    await expect(sent.getByRole("button", { name: "Decline" })).toHaveCount(0);
    await expect(sent.getByRole("button", { name: "Accept" })).toHaveCount(0);

    await driver.page.goto("/requests");
    const got = cards(driver.page).first();
    await expect(got.getByRole("button", { name: "Withdraw request" })).toBeVisible();
    await got.getByRole("button", { name: "Decline" }).click();
    await expect(
      content(driver.page).getByText("No requests are waiting for your reply."),
    ).toBeVisible();

    // A declined pair is closed for good: it is not suggested again.
    await rider.page.goto("/matches");
    await expect(cards(rider.page)).toHaveCount(2);
    await rider.context.close();
    await driver.context.close();
  });

  test("when the only seat is taken, the other waiting request says so and can only be cleared", async ({
    browser,
    baseURL,
  }) => {
    const gul = await signedIn(browser, baseURL!, "driver2"); // one seat
    const bushra = await signedIn(browser, baseURL!, "rider1"); // SMME, batch 2023
    const iqra = await signedIn(browser, baseURL!, "either1"); // SADA, batch 2024

    // Both ask for Gul's single seat.
    await iqra.page.goto("/matches");
    await iqra.page.getByRole("tab", { name: "As a ride seeker" }).click();
    await requestCard(iqra.page, "1 seat available");
    await bushra.page.goto("/matches");
    await requestCard(bushra.page, "1 seat available");

    // Gul accepts Bushra. The seat is gone.
    await gul.page.goto("/requests");
    await expect(gul.page.getByRole("tab", { name: /Incoming/ })).toContainText("2");
    await cards(gul.page)
      .filter({ hasText: "Batch 2023" })
      .getByRole("button", { name: "Accept" })
      .click();
    await expect(gul.page.getByRole("tab", { name: /Confirmed/ })).toContainText("1");

    // Iqra's request is still Gul's to answer, but it can't be accepted any more.
    await gul.page.reload();
    await expect(gul.page.getByRole("tab", { name: /Incoming/ })).toContainText("1");
    const stale = cards(gul.page).first();
    await expect(stale).toContainText("Batch 2024");
    await expect(
      stale.getByText("This ride is full now, so it can't be accepted."),
    ).toBeVisible();
    await expect(stale.getByRole("button", { name: "Accept" })).toHaveCount(0);
    await expect(stale.getByRole("button", { name: "Decline" })).toBeVisible();

    // And Iqra, who sent it, is told the same and can withdraw it.
    await iqra.page.goto("/requests");
    await iqra.page.getByRole("tab", { name: /Sent/ }).click();
    const mine = cards(iqra.page).first();
    await expect(
      mine.getByText("This ride is full now, so it can't be accepted."),
    ).toBeVisible();
    await expect(mine.getByRole("button", { name: "Withdraw request" })).toBeVisible();

    for (const p of [gul, bushra, iqra]) await p.context.close();
  });

  test("Refresh shows a new request without leaving the page", async ({
    browser,
    baseURL,
  }) => {
    const driver = await signedIn(browser, baseURL!, "driver1");
    const rider = await signedIn(browser, baseURL!, "rider1");
    await driver.page.goto("/dashboard");
    await expect(
      content(driver.page)
        .getByText(/waiting for your reply/i)
        .first(),
    ).toBeVisible();
    await expect(
      content(driver.page).getByText("1 request waiting for your reply."),
    ).toHaveCount(0);

    await rider.page.goto("/matches");
    await requestCard(rider.page, "3 seats available");

    await content(driver.page).getByRole("button", { name: "Refresh" }).click();
    await expect(
      content(driver.page).getByText("1 request waiting for your reply."),
    ).toBeVisible();
    await expect(content(driver.page).getByText(/^Updated /)).toBeVisible();
    await rider.context.close();
    await driver.context.close();
  });
});
