import { expect, test } from "@playwright/test";
import { content, resetAccounts, signedIn } from "./helpers";

test.beforeEach(resetAccounts);

test.describe("step sidebar", () => {
  test("shows the six steps on the left and highlights the current one", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1");
    await page.goto("/trips");
    const side = page.locator("nav.stepbar");
    await expect(side).toBeVisible();
    const box = (await side.boundingBox())!;
    expect(box.x).toBe(0);
    expect(box.height).toBeGreaterThan(500);
    for (const label of [
      "Welcome",
      "Account",
      "Dashboard",
      "My trips",
      "Matches",
      "Requests",
    ]) {
      await expect(side.getByRole("link", { name: new RegExp(label) })).toBeVisible();
    }
    await expect(side.locator('[aria-current="page"]')).toContainText("My trips");
    // The page window sits beside it, not under it.
    const sheet = (await page.locator(".sheet").boundingBox())!;
    expect(sheet.x).toBeGreaterThanOrEqual(box.x + box.width);
    await side.getByRole("link", { name: /Matches/ }).click();
    await expect(page).toHaveURL(/\/matches$/);
    await expect(side.locator('[aria-current="page"]')).toContainText("Matches");
    await context.close();
  });

  test("a new student sees later steps locked with what to do first", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "new");
    await page.goto("/dashboard");
    const side = page.locator("nav.stepbar");
    await expect(
      side.getByText("Finish setting up on your dashboard first").first(),
    ).toBeVisible();
    await expect(side.getByRole("link", { name: /My trips/ })).toHaveCount(0);
    await expect(side.getByRole("link", { name: /Matches/ })).toHaveCount(0);
    await expect(side.getByRole("link", { name: /Dashboard/ })).toBeVisible();
    await context.close();
  });

  test("finishing setup opens My trips in the sidebar without reloading", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "new");
    await page.goto("/dashboard");
    const side = page.locator("nav.stepbar");
    await expect(side.getByRole("link", { name: /My trips/ })).toHaveCount(0);
    await content(page).getByText("Find a ride").first().click();
    await content(page).getByRole("button", { name: "Continue" }).click();
    await expect(side.getByRole("link", { name: /My trips/ })).toBeVisible();
    // Matches still waits for a finished trip.
    await expect(side.getByText("Add a trip first").first()).toBeVisible();
    await context.close();
  });

  test("Save and continue on a new trip goes on to Locations, and the fare note fits the rider", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "rider2");
    await page.goto("/trips/new");
    const main = content(page);
    await main.getByLabel("Monday").check();
    const times = main.locator('input[type="time"]');
    await times.nth(0).fill("08:00");
    await times.nth(1).fill("16:30");
    await main.getByRole("button", { name: "Save and continue" }).click();
    await expect(page).toHaveURL(/\/trips\/[^/]+\/locations$/);
    await page.goto(page.url().replace(/locations$/, "vehicle"));
    await expect(content(page).getByText("What you would pay per ride.")).toBeVisible();
    await expect(content(page).getByText(/willing to receive/)).toHaveCount(0);
    await context.close();
  });

  test("phones keep the bottom tab bar and hide the sidebar", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1", {
      viewport: { width: 390, height: 844 },
    });
    await page.goto("/dashboard");
    await expect(page.locator("nav.tabbar")).toBeVisible();
    await expect(page.locator("nav.stepbar")).toBeHidden();
    await context.close();
  });
});

test.describe("guided tour", () => {
  test("appears on the first dashboard visit, can be skipped, and stays away after", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1", {
      tour: true,
    });
    await page.goto("/dashboard");
    const tour = page.getByRole("dialog", { name: "Welcome to NUST Carpool" });
    await expect(tour).toBeVisible();
    await tour.getByRole("button", { name: "Skip tour" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await expect(
      content(page).getByRole("heading", { name: /Welcome, Aisha/ }),
    ).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await context.close();
  });

  test("walks through every part with Next and can be replayed from Profile", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1", {
      tour: true,
    });
    await page.goto("/dashboard");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Start tour" }).click();
    const titles = [
      "Your journey, step by step",
      "Two quick settings",
      "1. Add your trip",
      "2. See who is going your way",
      "3. Send and answer requests",
      "Prefer a still page?",
      "You are all set",
    ];
    for (const [i, title] of titles.entries()) {
      await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
      await expect(page.locator(".tour-spot")).toBeVisible();
      if (i < titles.length - 1)
        await dialog.getByRole("button", { name: "Next" }).click();
    }
    await dialog.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.goto("/profile");
    await content(page).getByRole("button", { name: "Show the tour again" }).click();
    await expect(
      page.getByRole("dialog", { name: "Welcome to NUST Carpool" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await context.close();
  });

  test("waits until a new student has finished setting up", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "new", { tour: true });
    await page.goto("/dashboard");
    await expect(
      content(page).getByRole("heading", { name: /Welcome, Noor/ }),
    ).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await context.close();
  });
});
