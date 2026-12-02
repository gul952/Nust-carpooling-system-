import { expect, test } from "@playwright/test";
import { content, requestCard, resetAccounts, signedIn } from "./helpers";

test.beforeEach(resetAccounts);

test.describe("less on the screen at once, nothing removed", () => {
  test("a match card keeps its reasoning behind 'Why this match'", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "rider1");
    await page.goto("/matches");
    const card = content(page).locator("article").first();
    const why = card.locator("details");
    await expect(why).not.toHaveAttribute("open", "");
    await card.getByText("Why this match").click();
    await expect(why).toHaveAttribute("open", "");
    await expect(card.getByRole("listitem").first()).toBeVisible();
    await context.close();
  });

  test("the profile is a short page of sections that open on demand", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1");
    await page.goto("/profile");
    for (const id of ["looking-for", "details", "motion"]) {
      await expect(page.locator(`#${id}`)).not.toHaveAttribute("open", "");
    }
    await page.locator("#details summary").click();
    await expect(page.getByLabel("Full name")).toBeVisible();
    await context.close();
  });

  test("a trip's actions live in an Edit menu, and Escape closes it", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1");
    await page.goto("/trips");
    const menu = content(page).getByText("Edit trip");
    await menu.click();
    for (const item of ["Schedule", "Locations", "Vehicle and fare", "Delete trip…"]) {
      await expect(content(page).getByText(item, { exact: true })).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(
      content(page).getByText("Vehicle and fare", { exact: true }),
    ).toBeHidden();
    await context.close();
  });

  test("a trip with a confirmed carpool can't be deleted, and the reason is shown", async ({
    browser,
    baseURL,
  }) => {
    const rider = await signedIn(browser, baseURL!, "rider1");
    const driver = await signedIn(browser, baseURL!, "driver1");
    await rider.page.goto("/matches");
    await requestCard(rider.page, "3 seats available");
    await driver.page.goto("/requests");
    await content(driver.page)
      .locator("article")
      .first()
      .getByRole("button", { name: "Accept" })
      .click();
    await expect(driver.page.getByRole("tab", { name: /Confirmed/ })).toContainText("1");

    await driver.page.goto("/trips");
    await content(driver.page).getByText("Edit trip").click();
    await content(driver.page).getByText("Delete trip…").click();
    await content(driver.page).getByRole("button", { name: "Yes, delete" }).click();
    await expect(content(driver.page).getByRole("alert")).toContainText(
      "confirmed carpool",
    );
    // The trip is still there.
    await driver.page.goto("/trips");
    await expect(content(driver.page).getByText("Regular commute").first()).toBeVisible();
    await rider.context.close();
    await driver.context.close();
  });

  test("a student with both sides gets one tab per side, with the number to answer on it", async ({
    browser,
    baseURL,
  }) => {
    const either = await signedIn(browser, baseURL!, "either1");
    const rider = await signedIn(browser, baseURL!, "rider1");
    // Bushra asks Iqra's offering trip for a ride.
    await rider.page.goto("/matches");
    await requestCard(rider.page, "2 seats available");

    await either.page.goto("/dashboard");
    await expect(
      either.page.getByRole("tab", { name: /As a ride provider/ }),
    ).toContainText("1 to answer");
    await expect(
      content(either.page).getByText("1 request waiting for your reply."),
    ).toBeVisible();
    await rider.context.close();
    await either.context.close();
  });
});
