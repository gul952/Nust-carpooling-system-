import { expect, test } from "@playwright/test";

// The public step-by-step guide: it must open without logging in, show every picture, and link on.
test.describe("the how-it-works guide", () => {
  test("opens without logging in and every picture loads", async ({ page }) => {
    await page.goto("/how-it-works");
    await expect(
      page.getByRole("heading", { level: 1, name: /how nust carpool works/i }),
    ).toBeVisible();

    const pictures = page.locator("main img[src^='/guide/']");
    expect(await pictures.count()).toBeGreaterThanOrEqual(12);
    for (const img of await pictures.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect(img).toHaveJSProperty("complete", true);
      expect(
        await img.evaluate((el: HTMLImageElement) => el.naturalWidth),
      ).toBeGreaterThan(0);
      await expect(img).toHaveAttribute("alt", /\S/);
    }
  });

  test("links back to registration and login", async ({ page }) => {
    await page.goto("/how-it-works");
    await expect(
      page.getByRole("link", { name: /get started/i }).first(),
    ).toHaveAttribute("href", "/register");
    await expect(page.getByRole("link", { name: /log in/i }).first()).toBeVisible();
  });

  test("the landing page links to it", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /step-by-step guide/i }).click();
    await expect(page).toHaveURL(/\/how-it-works$/);
  });
});
