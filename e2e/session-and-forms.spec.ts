import { expect, test } from "@playwright/test";
import { PASSWORD, email, resetAccounts, signedIn } from "./helpers";

/**
 * Regression tests for bug 1 ("Welcome" looked like it logged you out) and bug 2 (the login button
 * looked grey but could still be pressed, and could be pressed twice).
 */
test.beforeAll(resetAccounts);

const header = (page: import("@playwright/test").Page) =>
  page.locator("header.site-header");

test("bug 1: Welcome keeps a signed-in student signed in, after refresh and back", async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await signedIn(browser, baseURL!, "rider1");
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // Click "Welcome" in the step sidebar (it goes to the home page).
  await page
    .locator("nav.stepbar")
    .getByRole("link", { name: /Welcome/ })
    .click();
  await expect(page).toHaveURL(/\/$/);
  // The header and the hero say "signed in", never "Log in" / "Register".
  await expect(header(page).getByRole("link", { name: "Dashboard" })).toBeVisible();
  await expect(header(page).getByRole("button", { name: "Log out" })).toBeVisible();
  await expect(header(page).getByRole("link", { name: "Log in" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open your dashboard" })).toBeVisible();

  // The session itself is untouched.
  expect((await context.request.get("/api/auth/me")).status()).toBe(200);

  // Refresh: still signed in.
  await page.reload();
  await expect(header(page).getByRole("button", { name: "Log out" })).toBeVisible();

  // Back: the dashboard opens, not the login page.
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(header(page).getByRole("button", { name: "Log out" })).toBeVisible();

  // Log in / Register pages send a signed-in student to the dashboard.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/register");
  await expect(page).toHaveURL(/\/dashboard/);

  // Other public pages also show the signed-in header.
  await page.goto("/how-it-works");
  await expect(header(page).getByRole("link", { name: "Dashboard" })).toBeVisible();
  await page.goto("/no-such-page");
  await expect(header(page).getByRole("link", { name: "Dashboard" })).toBeVisible();

  // Only "Log out" ends the session.
  await page.goto("/");
  await header(page).getByRole("button", { name: "Log out" }).click();
  await expect(header(page).getByRole("link", { name: "Log in" })).toBeVisible();
  expect((await context.request.get("/api/auth/me")).status()).toBe(401);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await context.close();
});

test("signed-out visitors still see Log in and Register on the home page", async ({
  page,
}) => {
  await page.goto("/");
  await expect(header(page).getByRole("link", { name: "Log in" })).toBeVisible();
  await expect(header(page).getByRole("link", { name: "Register" })).toBeVisible();
  await expect(header(page).getByRole("button", { name: "Log out" })).toHaveCount(0);
});

test("bug 2: the login button looks and behaves the same, and sends once", async ({
  page,
}) => {
  await page.goto("/login");
  const button = page.getByRole("button", { name: "Log in", exact: true });

  // Empty form: the button is enabled, looks enabled, and explains what is missing.
  await expect(button).toBeEnabled();
  expect(await button.evaluate((b) => getComputedStyle(b).opacity)).toBe("1");
  let posts = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/auth/login") && r.method() === "POST") posts++;
  });
  await button.click();
  await expect(page.getByText("Enter your NUST email.")).toBeVisible();
  await expect(page.getByText("Enter your password.")).toBeVisible();
  expect(posts).toBe(0);
  await expect(page.locator("#email")).toHaveAttribute("aria-invalid", "true");

  // Values the browser autofilled without telling React (no input events) are still used.
  await page.evaluate(
    ([e, p]) => {
      (document.getElementById("email") as HTMLInputElement).value = e;
      (document.getElementById("password") as HTMLInputElement).value = p;
    },
    [email("rider1"), PASSWORD],
  );

  // A double click sends exactly one login request.
  await button.dblclick();
  await expect(page).toHaveURL(/\/dashboard/);
  expect(posts).toBe(1);
});

test("bug 2: a wrong password shows an error and the button works again", async ({
  page,
}) => {
  await page.goto("/login");
  await page.locator("#email").fill(email("rider2"));
  await page.locator("#password").fill("not-the-password");
  const button = page.getByRole("button", { name: "Log in", exact: true });
  await button.click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(button).toBeEnabled();
});
