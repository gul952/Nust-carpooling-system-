import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { content, email, requestCard, resetAccounts, signedIn } from "./helpers";

/**
 * Re-takes the pictures on the "How it works" page (public/guide/*.png). Each picture is a real
 * page of the site, loaded with the test accounts, with numbered markers that match the numbered
 * notes in src/app/how-it-works/guide-content.ts. It does nothing unless GUIDE=1, so the normal
 * test run never rewrites the pictures:
 *
 *   GUIDE=1 npm run e2e -- e2e/capture-guide.spec.ts
 */
test.skip(!process.env.GUIDE, "Set GUIDE=1 to re-take the guide pictures");

const OUT = path.resolve(__dirname, "../public/guide");
const SIZES = path.resolve(__dirname, "../src/app/how-it-works/images.json");
const sizes: Record<string, { w: number; h: number }> = JSON.parse(
  (() => {
    try {
      return readFileSync(SIZES, "utf8");
    } catch {
      return "{}";
    }
  })(),
);

const VIEW = { width: 900, height: 900 };
test.use({ viewport: VIEW, colorScheme: "light" });
test.beforeAll(() => mkdirSync(OUT, { recursive: true }));
test.beforeEach(resetAccounts);

/** `side` puts the number to the right of the target instead of at its top-left corner. */
type Mark = { at: Locator; side?: "right" };

/** Draws numbered markers (and a dashed outline) around the targets, then saves the page content as a picture. */
async function snap(page: Page, name: string, marks: Mark[], region?: Locator) {
  const area = region ?? content(page);
  // The page's own bars (the journey strip, the tab bar) are fixed to the window edge and would
  // land in the middle of a tall picture, so they are hidden for the picture.
  await page.addStyleTag({
    content:
      "[data-guide-hide]{display:none !important} body{overflow:visible !important}",
  });
  await page.evaluate(() => {
    document.querySelectorAll("body *").forEach((el) => {
      const p = getComputedStyle(el).position;
      if ((p === "fixed" || p === "sticky") && !el.closest("main"))
        el.setAttribute("data-guide-hide", "1");
    });
    (document.activeElement as HTMLElement | null)?.blur();
    scrollTo(0, 0);
  });
  await area.first().scrollIntoViewIfNeeded();
  const boxes: { x: number; y: number; w: number; h: number; right: boolean }[] = [];
  for (const m of marks) {
    const el = m.at.first();
    await expect(el).toBeVisible();
    await el.scrollIntoViewIfNeeded();
    const b = (await el.boundingBox())!;
    const s = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
    boxes.push({
      x: b.x + s.x,
      y: b.y + s.y,
      w: b.width,
      h: b.height,
      right: m.side === "right",
    });
  }
  await page.evaluate((list) => {
    list.forEach((b, i) => {
      const box = document.createElement("div");
      box.setAttribute("data-guide", "1");
      Object.assign(box.style, {
        position: "absolute",
        left: `${b.x - 5}px`,
        top: `${b.y - 5}px`,
        width: `${b.w + 10}px`,
        height: `${b.h + 10}px`,
        border: "2px dashed #b7791f",
        borderRadius: "8px",
        pointerEvents: "none",
        zIndex: "99998",
      });
      const dot = document.createElement("div");
      dot.setAttribute("data-guide", "1");
      dot.textContent = String(i + 1);
      Object.assign(dot.style, {
        position: "absolute",
        left: `${b.right ? b.x + b.w + 10 : b.x - 27}px`,
        top: `${b.right ? b.y + b.h / 2 - 13 : b.y - 24}px`,
        width: "26px",
        height: "26px",
        borderRadius: "50%",
        background: "#12395f",
        color: "#fff",
        font: "700 14px/26px sans-serif",
        textAlign: "center",
        boxShadow: "0 0 0 2px #fff, 0 1px 4px rgba(0,0,0,.4)",
        pointerEvents: "none",
        zIndex: "99999",
      });
      document.body.append(box, dot);
    });
  }, boxes);

  // The picture is the part of the page that has something in it (text, fields, borders), plus a
  // little room for markers that sit outside its edge, so empty white space is not included.
  await area.first().scrollIntoViewIfNeeded();
  const used = await area.first().evaluate((root) => {
    const rootRect = root.getBoundingClientRect();
    let x1 = Infinity;
    let y1 = Infinity;
    let x2 = -Infinity;
    let y2 = -Infinity;
    const add = (r: DOMRect) => {
      if (r.width < 1 || r.height < 1) return;
      x1 = Math.min(x1, r.left);
      y1 = Math.min(y1, r.top);
      x2 = Math.max(x2, r.right);
      y2 = Math.max(y2, r.bottom);
    };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      add(range.getBoundingClientRect());
    }
    root.querySelectorAll("*").forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return;
      const border = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderLeftWidth);
      const control = /^(INPUT|SELECT|TEXTAREA|BUTTON|IMG|SVG)$/i.test(el.tagName);
      const r = el.getBoundingClientRect();
      if ((border > 0 || control) && r.width < rootRect.width * 0.999) add(r);
      else if (border > 0 || control) add(r);
    });
    document
      .querySelectorAll("[data-guide]")
      .forEach((el) => add(el.getBoundingClientRect()));
    return { x1, y1, x2, y2, sx: scrollX, sy: scrollY };
  });
  const pad = 32;
  const x = Math.max(0, used.x1 + used.sx - pad);
  const y = Math.max(0, used.y1 + used.sy - 30);
  const clip = {
    x,
    y,
    width: used.x2 + used.sx - x + pad,
    height: used.y2 + used.sy - y + 22,
  };
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true, clip });
  sizes[name] = { w: Math.round(clip.width), h: Math.round(clip.height) };
  writeFileSync(SIZES, JSON.stringify(sizes, null, 2) + "\n");
  await page.evaluate(() =>
    document.querySelectorAll("[data-guide]").forEach((e) => e.remove()),
  );
}

const radio = (page: Page, text: RegExp | string) =>
  page.locator("label").filter({ hasText: text }).first();

test("registration: scan, details, account, verify", async ({ page }) => {
  // A plain page, not the animated map behind a window: easier to read in a picture.
  await page.addInitScript(() => localStorage.setItem("nc-motion", "off"));
  await page.goto("/register");
  const main = page.locator("main").first();
  await expect(page.getByRole("button", { name: /Skip and enter/ })).toBeVisible();
  await snap(
    page,
    "register-scan",
    [
      { at: page.getByRole("button", { name: /Choose a photo/ }) },
      { at: page.getByRole("button", { name: /Skip and enter/ }) },
    ],
    main,
  );

  await page.getByRole("button", { name: /Skip and enter/ }).click();
  await page.getByLabel("Full name").fill("Ayesha Khan");
  await page.getByLabel("Department").selectOption({ index: 1 });
  await page.getByLabel(/Batch/).fill("2024");
  await snap(
    page,
    "register-details",
    [
      { at: page.getByLabel("Full name") },
      { at: page.getByLabel("Department") },
      { at: page.getByLabel(/Batch/) },
    ],
    main,
  );

  await page.getByRole("button", { name: "These are correct" }).click();
  await radio(page, /^Female$/).click();
  await radio(page, /^Bachelor/).click();
  await page.getByLabel("NUST university email").fill("ayesha.bscs24seecs@seecs.edu.pk");
  await page.getByLabel("Password").fill("Example-Pass-2026");
  await snap(
    page,
    "register-account",
    [
      { at: page.getByRole("group", { name: "Gender" }) },
      { at: page.getByRole("group", { name: "Degree level" }) },
      { at: page.getByLabel("NUST university email") },
      { at: page.getByLabel("Password") },
    ],
    main,
  );

  await page.goto("/verify?email=ayesha.bscs24seecs%40seecs.edu.pk");
  await page.getByLabel("Verification code").fill("482916");
  await snap(
    page,
    "verify",
    [
      { at: page.getByLabel("Verification code") },
      { at: page.getByRole("button", { name: /new code|Resend|again/i }) },
    ],
    page.locator("main").first(),
  );
});

test("first-time setup", async ({ browser, baseURL }) => {
  const { context, page } = await signedIn(browser, baseURL!, "new", {
    motion: "off",
    viewport: VIEW,
  });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Map animation" })).toBeVisible();
  await snap(page, "setup", [
    { at: page.getByRole("group", { name: "Map animation" }) },
    { at: page.getByRole("list", { name: "Your order, most important first" }) },
    { at: page.getByRole("group", { name: "What are you looking for?" }) },
  ]);
  await context.close();
});

test("adding a trip, from the first form to Activate", async ({ browser, baseURL }) => {
  const { context, page } = await signedIn(browser, baseURL!, "new", {
    motion: "off",
    viewport: VIEW,
  });
  const res = await page.request.post("/api/profile/mode", {
    data: { mode: "FIND" },
    headers: { Origin: new URL(baseURL!).origin },
  });
  expect(res.ok()).toBe(true);
  await page.goto("/trips/new");
  await page.getByLabel("Monday").check();
  await page.getByLabel("Wednesday").check();
  const times = page.locator('input[type="time"]');
  await expect(times.first()).toBeVisible();
  for (const [i, t] of ["08:00", "16:30", "08:00", "16:30"].entries())
    await times.nth(i).fill(t);
  await snap(page, "trip-new", [
    { at: page.getByRole("group", { name: "How often?" }) },
    { at: page.getByRole("group", { name: "Direction" }) },
    {
      at: page
        .locator("div")
        .filter({ has: page.getByLabel("Monday") })
        .last(),
    },
  ]);
  await page.getByRole("button", { name: "Save and continue" }).click();

  // A new trip is a draft with a checklist; the Locations link continues it.
  await expect(page).toHaveURL(/\/trips$/);
  await content(page)
    .getByRole("link", { name: /Locations/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/locations$/);
  await page.locator("#sector").selectOption({ label: "G-13/1" });
  await page.locator("#extra").fill("g13/2");
  await expect(page.getByText("Closest matches").first()).toBeVisible();
  await page.getByRole("button", { name: "+ G-13/2" }).first().click();
  await page.locator("#extra").fill("g14");
  await radio(page, /^Specific places$/).click();
  await page.locator("#campus-filter").fill("libr");
  await expect(page.getByText("Closest matches").nth(1)).toBeVisible();
  await snap(page, "locations", [
    { at: page.getByRole("group", { name: "Your main spot" }) },
    { at: page.locator("#extra") },
    { at: page.getByText("How far will you travel to meet your ride?") },
    { at: page.locator("#campus-filter") },
  ]);
  await page.locator("#extra").fill("");
  await page
    .getByRole("button", { name: /Central Library/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Save and continue" }).click();

  // Vehicle and fare
  await expect(page).toHaveURL(/\/vehicle$/);
  await expect(page.locator("#fare-min")).toBeVisible();
  await radio(page, /^Either$/).click();
  await page.locator("#fare-min").fill("350");
  await page.locator("#fare-max").fill("450");
  await snap(page, "vehicle", [
    {
      at: page
        .locator("section")
        .filter({ has: page.getByRole("group", { name: "Vehicle" }) })
        .first(),
    },
    {
      at: page
        .locator("section")
        .filter({ has: page.locator("#fare-min") })
        .first(),
    },
    { at: page.getByRole("button", { name: "Save and activate trip" }) },
  ]);
  await page.getByRole("button", { name: "Save", exact: true }).click();

  // The trips list, with the new draft waiting to be activated
  await expect(page).toHaveURL(/\/trips$/);
  await expect(content(page).getByText("Trip 1").first()).toBeVisible();
  await snap(page, "trips", [
    {
      at: content(page)
        .getByText(/^Trip 1$/)
        .first(),
    },
    { at: content(page).getByRole("button", { name: "Activate trip" }).first() },
  ]);
  await context.close();
});

test("matches, requests and a confirmed carpool", async ({ browser, baseURL }) => {
  const rider = await signedIn(browser, baseURL!, "rider1", { viewport: VIEW });
  const driver = await signedIn(browser, baseURL!, "driver1", { viewport: VIEW });

  await rider.page.goto("/matches");
  const first = content(rider.page).locator("article:visible").first();
  await expect(first).toBeVisible();
  await snap(rider.page, "matches", [
    { at: first.locator("p").filter({ hasText: /%/ }).first() },
    { at: first.getByText("Why this match") },
    { at: first.getByRole("button", { name: "Request match" }) },
  ]);

  await requestCard(rider.page, "3 seats available");
  await driver.page.goto("/requests");
  const incoming = content(driver.page).locator("article:visible").first();
  await expect(incoming.getByRole("button", { name: "Accept" })).toBeVisible();
  await snap(driver.page, "requests", [
    { at: incoming.getByRole("button", { name: "Accept" }) },
    { at: incoming.getByRole("button", { name: "Decline" }) },
    { at: incoming.getByRole("button", { name: "Withdraw request" }) },
  ]);
  await incoming.getByRole("button", { name: "Accept" }).click();
  await driver.page.getByRole("tab", { name: /Confirmed/ }).click();
  const done = content(driver.page).locator("article:visible").first();
  await expect(done.getByText(email("rider1")).first()).toBeVisible();
  await snap(driver.page, "confirmed", [
    { at: done.getByRole("heading").first(), side: "right" },
    { at: done.getByText(email("rider1")).first(), side: "right" },
    { at: done.getByRole("button", { name: "Cancel match" }), side: "right" },
  ]);
  await rider.context.close();
  await driver.context.close();
});
