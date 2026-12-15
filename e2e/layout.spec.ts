import { expect, test } from "@playwright/test";
import { content, resetAccounts, signedIn } from "./helpers";

const SIGNED_OUT = ["/", "/login", "/register"];
const SIGNED_IN = ["/dashboard", "/trips", "/matches", "/requests", "/profile"];

// Every test starts from fresh accounts: the animation choice is saved on the account, and an
// account's saved choice wins over the one in the browser, so it must not leak from test to test.
test.beforeEach(resetAccounts);

test.describe("the screens", () => {
  test("log in shows only the form: no side panel and no footer bar", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
    await expect(page.locator("aside")).toHaveCount(0);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByText("For NUST students only")).toHaveCount(0);
  });

  test("no page has the old footer bar", async ({ browser, baseURL }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1");
    for (const path of [...SIGNED_OUT, ...SIGNED_IN]) {
      await page.goto(path);
      await expect(page.getByText("For NUST students only")).toHaveCount(0);
      await expect(
        page.getByText("Names, emails and fares stay private until both of you accept"),
      ).toHaveCount(0);
    }
    await context.close();
  });

  test("with animation on, the window sits over a blurred map and covers most of the screen", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1", {
      motion: "on",
    });
    await page.goto("/dashboard");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "on");
    await expect(page.locator(".stage-world img")).toHaveCount(1);
    const box = (await page.locator(".sheet").boundingBox())!;
    const view = page.viewportSize()!;
    // It fills the space beside the step sidebar.
    const side = (await page.locator("nav.stepbar").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(side.width);
    expect(box.width).toBeGreaterThan((view.width - side.width) * 0.9);
    expect(box.height).toBeGreaterThan(view.height * 0.8);
    // The map behind it is blurred, not hidden.
    const veil = await page
      .locator(".stage")
      .evaluate((el) => getComputedStyle(el, "::before").backdropFilter);
    expect(veil).toContain("blur");
    await context.close();
  });

  test("with animation on, moving to another stop shows the car and then the window grows back", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1", {
      motion: "on",
    });
    await page.goto("/dashboard");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "on");

    // The window is out of the way for only about half a second, which is too short to catch by
    // polling. So the page itself looks at every frame and writes down what it saw.
    await page.evaluate(() => {
      const seen = {
        travelled: false,
        hiddenWhileTravelling: false,
        backAfterwards: false,
      };
      (window as unknown as { __journey: typeof seen }).__journey = seen;
      const html = document.documentElement;
      const look = () => {
        const sheet = document.querySelector(".sheet");
        const hidden = !!sheet && getComputedStyle(sheet).visibility === "hidden";
        const travelling = html.dataset.travel === "1";
        if (travelling) seen.travelled = true;
        if (travelling && hidden) seen.hiddenWhileTravelling = true;
        if (seen.travelled && !travelling && sheet && !hidden) seen.backAfterwards = true;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });

    await page.getByRole("link", { name: "Matches" }).first().click();
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              (window as unknown as { __journey: { backAfterwards: boolean } }).__journey
                .backAfterwards,
          ),
        { timeout: 20_000 },
      )
      .toBe(true);
    const seen = await page.evaluate(
      () => (window as unknown as { __journey: Record<string, boolean> }).__journey,
    );
    expect(seen.travelled, "the car drove").toBe(true);
    expect(seen.hiddenWhileTravelling, "the window stepped aside for it").toBe(true);
    await expect(page).toHaveURL(/\/matches$/);
    await context.close();
  });

  test("with animation off it is a plain website: no map is even downloaded", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedIn(browser, baseURL!, "driver1", {
      motion: "off",
    });
    const maps: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("nust-map")) maps.push(r.url());
    });
    for (const path of ["/", "/login", ...SIGNED_IN]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
      await expect(page.locator(".stage-world img")).toHaveCount(0);
    }
    expect(maps).toEqual([]);
    await context.close();
  });
});

test.describe("on a phone", () => {
  const phone = { width: 390, height: 844 };

  for (const motion of ["on", "off"] as const) {
    test(`nothing is wider than the screen (animation ${motion})`, async ({
      browser,
      baseURL,
    }) => {
      const { context, page } = await signedIn(browser, baseURL!, "either1", {
        motion,
        viewport: phone,
      });
      for (const path of [...SIGNED_OUT, ...SIGNED_IN]) {
        await page.goto(path);
        await expect(content(page)).toBeVisible();
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
      }
      await context.close();
    });
  }

  test("the log-in card is small and the map shows blurred behind it", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, viewport: phone });
    await context.addInitScript(() => localStorage.setItem("nc-motion", "on"));
    const page = await context.newPage();
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
    const box = (await page.locator(".sheet").boundingBox())!;
    expect(box.height).toBeLessThan(phone.height * 0.75);
    await expect(page.locator(".stage-world img")).toHaveCount(1);
    await context.close();
  });
});
