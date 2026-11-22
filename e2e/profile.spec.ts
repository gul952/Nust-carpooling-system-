import { expect, test } from "@playwright/test";
import { content, requestCard, resetAccounts, signedIn } from "./helpers";

test.beforeEach(resetAccounts);

test.describe("first-time setup", () => {
  test("choosing animation off and then offering rides is remembered on the account", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "new", { motion: "on" });
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Map animation" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "What are you looking for?" }),
    ).toBeVisible();

    await page.locator('label:has(input[name="motion"][value="off"])').click();
    await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
    await page.locator('label:has(input[name="mode"][value="OFFER"])').click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "My ride offers" })).toBeVisible();
    // Only the side they chose: no rider tab or section.
    await expect(page.getByRole("tab", { name: "As a ride seeker" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "My ride requirements" })).toHaveCount(
      0,
    );

    // A different browser that has never been used (nothing saved in it) gets the same choice.
    const other = await browser.newContext({ baseURL });
    const res = await other.request.post("/api/auth/login", {
      data: { email: "new@carpool-test.seecs.edu.pk", password: "Test-Carpool-2026!" },
      headers: { Origin: new URL(baseURL!).origin },
    });
    expect(res.ok()).toBe(true);
    const page2 = await other.newPage();
    await page2.goto("/dashboard");
    await expect(page2.locator("html")).toHaveAttribute("data-motion", "off");
    await expect(page2.locator(".stage-world img")).toHaveCount(0);
    await other.close();
    await context.close();
  });
});

test.describe("switching from Either to offering rides", () => {
  test("the rider side goes away everywhere, with a clear warning first, and returns with Either", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "either1");

    // Both sides to begin with.
    await page.goto("/dashboard");
    await expect(page.getByRole("tab", { name: "As a ride provider" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "As a ride seeker" })).toBeVisible();

    // Send one request as a rider, so something is waiting.
    await page.goto("/matches");
    await page.getByRole("tab", { name: "As a ride seeker" }).click();
    await requestCard(page, "3 seats available");

    // The Change link opens the right section by itself.
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "Change" }).click();
    await expect(page).toHaveURL(/\/profile#looking-for$/);
    await expect(page.locator("#looking-for")).toHaveJSProperty("open", true);

    const picker = page.locator("#looking-for");
    await picker.locator('label:has(input[name="mode"][value="OFFER"])').click();
    await expect(
      picker.getByText("You will no longer see the ride seeker side."),
    ).toBeVisible();
    await expect(
      picker.getByText(/1 trip as a ride seeker will be kept but hidden/),
    ).toBeVisible();
    await expect(
      picker.getByText(/1 request still waiting on that side will be withdrawn/),
    ).toBeVisible();
    await picker.getByRole("button", { name: "Save and withdraw 1 request" }).click();
    await expect(
      picker.getByText("Saved. 1 waiting request was withdrawn."),
    ).toBeVisible();

    // Every page now shows only the provider side.
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "My ride offers" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "As a ride seeker" })).toHaveCount(0);
    await expect(
      content(page).getByText("1 trip on the side you switched off is kept but hidden."),
    ).toBeVisible();

    await page.goto("/trips");
    await expect(content(page).getByText("Offering a ride").first()).toBeVisible();
    await expect(content(page).getByText("Looking for a ride")).toHaveCount(0);
    await expect(
      content(page).getByText("1 trip on the side you switched off is kept but hidden."),
    ).toBeVisible();

    await page.goto("/matches");
    await expect(page.getByRole("tab", { name: "As a ride seeker" })).toHaveCount(0);

    // The request that was waiting is gone from Requests.
    await page.goto("/requests");
    await page.getByRole("tab", { name: /Sent/ }).click();
    await expect(content(page).locator("article")).toHaveCount(0);

    // Choosing Either again brings the hidden trip and the rider side back.
    await page.goto("/profile#looking-for");
    await page
      .locator('#looking-for label:has(input[name="mode"][value="EITHER"])')
      .click();
    await page.locator("#looking-for").getByRole("button", { name: "Save" }).click();
    await expect(page.locator("#looking-for").getByText("Saved.")).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.getByRole("tab", { name: "As a ride seeker" })).toBeVisible();
    await context.close();
  });

  test("a student who only finds rides never sees the provider side", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "rider1");
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { name: "My ride requirements" }),
    ).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
    await page.goto("/trips");
    await expect(content(page).getByText("Offering a ride")).toHaveCount(0);
    await context.close();
  });
});
