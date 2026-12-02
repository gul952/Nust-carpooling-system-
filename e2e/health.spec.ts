import { expect, test, type Page } from "@playwright/test";
import { content, resetAccounts, signedIn } from "./helpers";

test.beforeEach(resetAccounts);

const PUBLIC = ["/", "/login", "/register", "/forgot-password"];
const APP = ["/dashboard", "/trips", "/trips/new", "/matches", "/requests", "/profile"];

/** Collects everything a visitor's browser would complain about while pages load. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`error on ${page.url()}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") {
      problems.push(`${m.type()} on ${page.url()}: ${m.text()}`);
    }
  });
  page.on("response", (r) => {
    if (r.status() >= 400) problems.push(`${r.status()} for ${r.url()}`);
  });
  page.on("requestfailed", (r) => {
    // A page that is left while it is still loading something cancels it; that is not a fault.
    if (r.failure()?.errorText !== "net::ERR_ABORTED") {
      problems.push(`request failed: ${r.url()} (${r.failure()?.errorText})`);
    }
  });
  return problems;
}

for (const motion of ["on", "off"] as const) {
  test(`no page logs an error, warns, or loads a broken file (animation ${motion})`, async ({
    browser,
    baseURL,
  }) => {
    // Signed out first: the public pages.
    const visitor = await browser.newContext({ baseURL });
    await visitor.addInitScript((m) => localStorage.setItem("nc-motion", m), motion);
    const visitorPage = await visitor.newPage();
    const visitorProblems = watch(visitorPage);
    for (const path of PUBLIC) {
      await visitorPage.goto(path);
      await expect(content(visitorPage)).toBeVisible();
    }
    expect(visitorProblems).toEqual([]);
    await visitor.close();

    // Then a student who can use both sides, so every part of every page is on screen.
    const { context, page } = await signedIn(browser, baseURL!, "either1", { motion });
    const problems = watch(page);
    for (const path of APP) {
      await page.goto(path);
      await expect(content(page)).toBeVisible();
    }
    expect(problems).toEqual([]);
    await context.close();
  });
}
