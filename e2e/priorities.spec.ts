import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { resetAccounts, signedIn } from "./helpers";

test.beforeEach(resetAccounts);

test.describe("what matters most", () => {
  test("is asked at first setup, saved at once, and shown again in the profile", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "new", { motion: "off" });
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { name: "What matters most to you?" }),
    ).toBeVisible();
    const list = page.getByRole("list", { name: "Your order, most important first" });
    await expect(list.getByRole("listitem")).toHaveCount(5);
    await expect(list.getByRole("listitem").first()).toContainText("Pickup area");

    // Move Fare to the top: four moves up.
    for (let i = 0; i < 4; i++)
      await page.getByRole("button", { name: "Move Fare up" }).click();
    await expect(list.getByRole("listitem").first()).toContainText("Fare");
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();

    // Finish setup, then the profile shows the saved order.
    await page.locator('label:has(input[name="mode"][value="FIND"])').click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.goto("/profile#priorities");
    const saved = page.getByRole("list", { name: "Your order, most important first" });
    await expect(saved.getByRole("listitem").first()).toContainText("Fare");

    // Back to the usual order.
    await page.getByRole("button", { name: "Back to the usual order" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    await page.reload();
    await expect(
      page
        .getByRole("list", { name: "Your order, most important first" })
        .getByRole("listitem")
        .first(),
    ).toContainText("Pickup area");
    await context.close();
  });

  test("the email alert is off by default and the choice is remembered", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1", {
      motion: "off",
    });
    await page.goto("/profile#alerts");
    const box = page.getByRole("checkbox", { name: /Email me about strong new matches/ });
    await expect(box).not.toBeChecked();
    const saved = page.waitForResponse("**/api/profile/notifications");
    await box.check();
    expect((await saved).ok()).toBe(true);
    await page.reload();
    await expect(
      page.getByRole("checkbox", { name: /Email me about strong new matches/ }),
    ).toBeChecked();
    await context.close();
  });

  test("a match that appeared since the last visit carries a New badge", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "rider1", {
      motion: "off",
    });
    const db = async <T>(sql: string, params: unknown[] = []) => {
      const client = new Client({
        connectionString:
          process.env.E2E_DATABASE_URL ??
          `postgresql://postgres:postgres@127.0.0.1:${process.env.E2E_DB_PORT ?? 55434}/postgres`,
      });
      await client.connect();
      try {
        return (await client.query(sql, params)).rows as T[];
      } finally {
        await client.end();
      }
    };
    const who = "rider1@carpool-test.seecs.edu.pk";
    const setSeen = (when: string) =>
      db(`UPDATE "Student" SET "matchesSeenAt" = $1 WHERE email = $2`, [when, who]);
    const getSeen = async () =>
      String(
        (
          await db<{ t: Date | null }>(
            `SELECT "matchesSeenAt" AS t FROM "Student" WHERE email = $1`,
            [who],
          )
        )[0]?.t ?? "",
      );
    const badges = page.getByText("New", { exact: true });
    // Leaving Matches tells the server the student has looked (a background request that the
    // browser cannot show us), so wait until the saved time changes before touching it ourselves.
    const leave = async () => {
      const before = await getSeen();
      await page.goto("/profile");
      await expect.poll(getSeen).not.toBe(before);
    };

    await page.goto("/matches");
    await expect(page.getByRole("heading", { name: "Your matches" })).toBeVisible();
    await expect(badges).toHaveCount(0); // never visited: nothing is new
    await leave();

    await setSeen("2020-01-01T00:00:00Z"); // an old visit: everything there now is new
    await page.goto("/matches");
    await expect(badges.first()).toBeVisible();
    await leave();

    await setSeen("2100-01-01T00:00:00Z"); // looked since: nothing is new
    await page.goto("/matches");
    await expect(page.getByRole("heading", { name: "Your matches" })).toBeVisible();
    await expect(badges).toHaveCount(0);
    await context.close();
  });
});
