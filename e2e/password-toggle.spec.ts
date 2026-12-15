import { type Page, expect, test } from "@playwright/test";

/**
 * Owner report (15 Dec): after "at least 10 characters" appeared, the eye icon to see the password
 * was gone. The reset page had no Show button of its own (only Edge's built-in eye, which vanishes
 * once the field loses focus). Every password field now has a Show / Hide button that stays there
 * after a validation error.
 */

async function expectToggleWorks(page: Page, field: string, buttonIndex = 0) {
  const input = page.locator(`#${field}`);
  const button = page.getByRole("button", { name: /show password/i }).nth(buttonIndex);
  await expect(button).toBeVisible();
  await expect(input).toHaveAttribute("type", "password");
  await button.click();
  await expect(input).toHaveAttribute("type", "text");
  await page
    .getByRole("button", { name: /hide password/i })
    .first()
    .click();
  await expect(input).toHaveAttribute("type", "password");
}

test("reset page: both password boxes keep Show after a too-short password", async ({
  page,
}) => {
  await page.goto("/reset-password?email=nobody%40seecs.edu.pk");
  await page.locator("#code").fill("123456");
  await page.locator("#password").fill("short1");
  await page.locator("#confirm").fill("short1");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText(/10 characters/).first()).toBeVisible();

  await expect(page.getByRole("button", { name: /show password/i })).toHaveCount(2);
  await expectToggleWorks(page, "password", 0);
  await expectToggleWorks(page, "confirm", 1);
});

test("login page: Show stays after an error", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expectToggleWorks(page, "password");
});
