import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { content, email, resetAccounts, signedIn, type Person } from "./helpers";

/**
 * Matching with several students at once, each in their own browser session (separate cookies), on
 * the throw-away database seeded from docs/test-accounts/seed.sql. Written from docs/SPEC.md first:
 * every test name is the expected result, and the assertions are the actual result.
 * Fills the gaps left by matching.spec.ts: score order, races for the last seat and for one rider,
 * expiry, past events, inactive students, administrator pairing and every error status.
 */
test.beforeEach(async () => {
  // The admin test makes a test account an administrator; undo that first so the reset can run.
  await db(async (c) => {
    await c.query(`DELETE FROM "AdminAction" WHERE "adminId" LIKE 'tst_%'`);
    await c.query(`UPDATE "Student" SET role='STUDENT' WHERE id LIKE 'tst_%'`);
  });
  await resetAccounts();
});

const db = async <T>(fn: (c: Client) => Promise<T>) => {
  const c = new Client({
    connectionString:
      process.env.E2E_DATABASE_URL ??
      `postgresql://postgres:postgres@127.0.0.1:${process.env.E2E_DB_PORT ?? 55434}/postgres`,
  });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
};
const trip = (local: string, side: "offer" | "find") => `tst_${local}_${side}`;
const origin = (baseURL: string) => ({ Origin: new URL(baseURL).origin });

async function post(r: APIRequestContext, baseURL: string, url: string, data: unknown) {
  return r.post(url, { data, headers: origin(baseURL) });
}
async function ask(p: Person, baseURL: string, mine: string, theirs: string) {
  const res = await post(p.context.request, baseURL, "/api/matches/request", {
    tripId: mine,
    otherTripId: theirs,
  });
  expect(res.status(), await res.text()).toBe(200);
  return (await res.json()).matchId as string;
}
const statusOf = (id: string) =>
  db(
    async (c) =>
      (await c.query(`SELECT status FROM "Match" WHERE id=$1`, [id])).rows[0]?.status,
  );
const percents = async (page: Page) =>
  (await content(page).locator("article:visible").allInnerTexts()).map((t) =>
    Number(/(\d+)\s*%/.exec(t)?.[1]),
  );

test("SPEC score order: cards are listed best score first, each with a plain explanation", async ({
  browser,
  baseURL,
}) => {
  const rider = await signedIn(browser, baseURL!, "rider1");
  await rider.page.goto("/matches");
  await expect(content(rider.page).locator("article:visible")).toHaveCount(3);
  const p = await percents(rider.page);
  expect(p.length).toBe(3);
  expect([...p].sort((a, b) => b - a)).toEqual(p);
  const first = content(rider.page).locator("article:visible").first();
  await first.getByText("Why this match").click();
  await expect(first).toContainText(/✓|Same|Near|time|Going to NUST/i);
  await rider.context.close();
});

test("SPEC privacy: before both accept the other side sees no name, email or fare; after, both see name and email", async ({
  browser,
  baseURL,
}) => {
  const rider = await signedIn(browser, baseURL!, "rider1");
  const driver = await signedIn(browser, baseURL!, "driver1");
  const id = await ask(rider, baseURL!, trip("rider1", "find"), trip("driver1", "offer"));

  for (const [p, other] of [
    [driver, "rider1"],
    [rider, "driver1"],
  ] as const) {
    const json = await (await p.context.request.get("/api/requests")).text();
    expect(json).not.toContain(email(other));
    expect(json).not.toMatch(/fareMin|fareMax|Bushra|Aisha/);
    await p.page.goto("/requests");
    const html = await p.page.content();
    expect(html).not.toContain(email(other));
  }

  expect(
    (
      await post(driver.context.request, baseURL!, `/api/matches/${id}`, {
        action: "ACCEPT",
      })
    ).status(),
  ).toBe(200);
  expect(await statusOf(id)).toBe("CONFIRMED");
  const after = await (await rider.context.request.get("/api/requests")).text();
  expect(after).toContain(email("driver1"));
  expect(after).not.toMatch(/fareMin|fareMax/);
  for (const p of [rider, driver]) await p.context.close();
});

test("SPEC seats: two riders competing for the last seat, accepted at the same moment, give exactly one carpool", async ({
  browser,
  baseURL,
}) => {
  const bushra = await signedIn(browser, baseURL!, "rider1");
  const iqra = await signedIn(browser, baseURL!, "either1");
  const a = await ask(bushra, baseURL!, trip("rider1", "find"), trip("driver2", "offer"));
  const b = await ask(iqra, baseURL!, trip("either1", "find"), trip("driver2", "offer"));
  // Gul (1 seat) presses Accept on both in two windows at once.
  const gul1 = await signedIn(browser, baseURL!, "driver2");
  const gul2 = await signedIn(browser, baseURL!, "driver2");
  const results = await Promise.all([
    post(gul1.context.request, baseURL!, `/api/matches/${a}`, { action: "ACCEPT" }),
    post(gul2.context.request, baseURL!, `/api/matches/${b}`, { action: "ACCEPT" }),
  ]);
  const statuses = [await statusOf(a), await statusOf(b)];
  expect(statuses.filter((s) => s === "CONFIRMED")).toHaveLength(1);
  expect(results.filter((r) => r.ok())).toHaveLength(1);
  const seats = await db(
    async (c) =>
      (
        await c.query(`SELECT "seatsAvailable" FROM "Trip" WHERE id=$1`, [
          trip("driver2", "offer"),
        ])
      ).rows[0].seatsAvailable,
  );
  expect(seats).toBe(0);
  for (const p of [bushra, iqra, gul1, gul2]) await p.context.close();
});

test("SPEC double booking: two drivers accepting the same rider at the same moment give one carpool", async ({
  browser,
  baseURL,
}) => {
  const rider = await signedIn(browser, baseURL!, "rider1");
  const a = await ask(rider, baseURL!, trip("rider1", "find"), trip("driver1", "offer"));
  const b = await ask(rider, baseURL!, trip("rider1", "find"), trip("driver2", "offer"));
  const aisha = await signedIn(browser, baseURL!, "driver1");
  const gul = await signedIn(browser, baseURL!, "driver2");
  await Promise.all([
    post(aisha.context.request, baseURL!, `/api/matches/${a}`, { action: "ACCEPT" }),
    post(gul.context.request, baseURL!, `/api/matches/${b}`, { action: "ACCEPT" }),
  ]);
  const statuses = [await statusOf(a), await statusOf(b)];
  expect(statuses.filter((s) => s === "CONFIRMED")).toHaveLength(1);
  for (const p of [rider, aisha, gul]) await p.context.close();
});

test("SPEC decline and withdraw: a declined pair cannot be asked again; a withdrawn one disappears for both", async ({
  browser,
  baseURL,
}) => {
  const rider = await signedIn(browser, baseURL!, "rider1");
  const driver = await signedIn(browser, baseURL!, "driver1");
  const id = await ask(rider, baseURL!, trip("rider1", "find"), trip("driver1", "offer"));
  // The requester cannot decline their own request.
  expect(
    (
      await post(rider.context.request, baseURL!, `/api/matches/${id}`, {
        action: "DECLINE",
      })
    ).ok(),
  ).toBe(false);
  expect(
    (
      await post(driver.context.request, baseURL!, `/api/matches/${id}`, {
        action: "DECLINE",
      })
    ).ok(),
  ).toBe(true);
  const again = await post(rider.context.request, baseURL!, "/api/matches/request", {
    tripId: trip("rider1", "find"),
    otherTripId: trip("driver1", "offer"),
  });
  expect(again.ok()).toBe(false);

  const id2 = await ask(
    rider,
    baseURL!,
    trip("rider1", "find"),
    trip("driver2", "offer"),
  );
  expect(
    (
      await post(rider.context.request, baseURL!, `/api/matches/${id2}`, {
        action: "CANCEL",
      })
    ).ok(),
  ).toBe(true);
  const gul = await signedIn(browser, baseURL!, "driver2");
  const list = await (await gul.context.request.get("/api/requests")).json();
  expect(
    list.items.filter(
      (i: { id: string; status: string }) => i.id === id2 && i.status !== "CANCELLED",
    ),
  ).toHaveLength(0);
  for (const p of [rider, driver, gul]) await p.context.close();
});

test("SPEC expiry: a request nobody answered for 7 days disappears and the pair can be asked again", async ({
  browser,
  baseURL,
}) => {
  const rider = await signedIn(browser, baseURL!, "rider1");
  const id = await ask(rider, baseURL!, trip("rider1", "find"), trip("driver1", "offer"));
  await db((c) =>
    c.query(`UPDATE "Match" SET "requestedAt" = now() - interval '8 days' WHERE id=$1`, [
      id,
    ]),
  );
  const driver = await signedIn(browser, baseURL!, "driver1");
  await driver.page.goto("/requests");
  await expect(content(driver.page).locator("article:visible")).toHaveCount(0);
  expect(await statusOf(id)).toBeUndefined();
  await ask(rider, baseURL!, trip("rider1", "find"), trip("driver1", "offer"));
  for (const p of [rider, driver]) await p.context.close();
});

test("SPEC events: a past event stops matching; the same event on the same date matches", async ({
  browser,
  baseURL,
}) => {
  const laiba = await signedIn(browser, baseURL!, "event2");
  await laiba.page.goto("/matches");
  await expect(content(laiba.page).locator("article:visible")).toHaveCount(1);
  await db((c) =>
    c.query(
      `UPDATE "Trip" SET "eventDate" = (now() AT TIME ZONE 'Asia/Karachi')::date - 2 WHERE id IN ($1,$2)`,
      [trip("event1", "offer"), trip("event2", "find")],
    ),
  );
  await laiba.page.reload();
  await expect(content(laiba.page).locator("article:visible")).toHaveCount(0);
  const late = await post(laiba.context.request, baseURL!, "/api/matches/request", {
    tripId: trip("event2", "find"),
    otherTripId: trip("event1", "offer"),
  });
  expect(late.ok()).toBe(false);
  await laiba.context.close();
});

test("SPEC inactive users: a student who switches availability on appears; off again and she goes", async ({
  browser,
  baseURL,
}) => {
  const aisha = await signedIn(browser, baseURL!, "driver1");
  const jaza = await signedIn(browser, baseURL!, "paused");
  const count = async () => {
    const r = await aisha.context.request.get(
      `/api/matches?tripId=${trip("driver1", "offer")}`,
    );
    const { feed } = await r.json();
    return feed.suggested.length + feed.others.length;
  };
  const before = await count();
  expect(
    (
      await post(jaza.context.request, baseURL!, "/api/profile/availability", {
        status: "ACTIVE",
      })
    ).ok(),
  ).toBe(true);
  expect(await count()).toBe(before + 1);
  await post(jaza.context.request, baseURL!, "/api/profile/availability", {
    status: "INACTIVE",
  });
  expect(await count()).toBe(before);
  for (const p of [aisha, jaza]) await p.context.close();
});

test("SPEC roles: the Either student is matched as a provider and as a seeker, never with herself", async ({
  browser,
  baseURL,
}) => {
  const iqra = await signedIn(browser, baseURL!, "either1");
  for (const side of ["offer", "find"] as const) {
    const r = await iqra.context.request.get(
      `/api/matches?tripId=${trip("either1", side)}`,
    );
    expect(r.status()).toBe(200);
    const { feed } = await r.json();
    const ids = [...feed.suggested, ...feed.others].map(
      (c: { tripId: string }) => c.tripId,
    );
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.some((t: string) => t.startsWith("tst_either1"))).toBe(false);
  }
  await iqra.context.close();
});

test("SPEC admin pairing: the administrator sends a pairing, nothing is confirmed until both accept", async ({
  browser,
  baseURL,
}) => {
  // Only in this throw-away database: make the account with no trips an administrator.
  await db((c) => c.query(`UPDATE "Student" SET role='ADMIN' WHERE id='tst_new'`));
  const admin = await signedIn(browser, baseURL!, "new");
  const student = await signedIn(browser, baseURL!, "rider2");
  const pairing = {
    providerTripId: trip("driver1", "offer"),
    seekerTripId: trip("rider1", "find"),
  };

  // A student is refused (403) before the body is even read.
  expect(
    (
      await post(student.context.request, baseURL!, "/api/admin/matches", pairing)
    ).status(),
  ).toBe(403);
  expect(
    (await post(student.context.request, baseURL!, "/api/admin/matches", {})).status(),
  ).toBe(403);

  const sent = await post(admin.context.request, baseURL!, "/api/admin/matches", pairing);
  expect(sent.status(), await sent.text()).toBe(200);
  const id = await db(
    async (c) =>
      (
        await c.query(
          `SELECT id FROM "Match" WHERE "providerTripId"=$1 AND "seekerTripId"=$2`,
          [pairing.providerTripId, pairing.seekerTripId],
        )
      ).rows[0].id as string,
  );
  const rider = await signedIn(browser, baseURL!, "rider1");
  const driver = await signedIn(browser, baseURL!, "driver1");
  await post(rider.context.request, baseURL!, `/api/matches/${id}`, { action: "ACCEPT" });
  expect(await statusOf(id)).not.toBe("CONFIRMED");
  await post(driver.context.request, baseURL!, `/api/matches/${id}`, {
    action: "ACCEPT",
  });
  expect(await statusOf(id)).toBe("CONFIRMED");

  await admin.page.goto("/admin");
  await expect(admin.page.getByRole("heading", { level: 1 })).toBeVisible();
  // A student who types the address gets "not found" and never sees the admin area.
  await student.page.goto("/admin");
  await expect(student.page.getByText("We could not find that page")).toBeVisible();
  for (const p of [admin, student, rider, driver]) await p.context.close();
  // Put the account back (and drop its audit rows) so the next reset can delete it.
  await db(async (c) => {
    await c.query(`DELETE FROM "AdminAction" WHERE "adminId"='tst_new'`);
    await c.query(`UPDATE "Student" SET role='STUDENT' WHERE id='tst_new'`);
  });
});

test("SECURITY statuses: 401 signed out, 403 other site, 404 someone else's, 422 bad input", async ({
  browser,
  baseURL,
  request,
}) => {
  // 401: signed out.
  expect((await request.get("/api/requests")).status()).toBe(401);
  expect((await post(request, baseURL!, "/api/trips", {})).status()).toBe(401);

  const rider = await signedIn(browser, baseURL!, "rider1");
  const other = await signedIn(browser, baseURL!, "rider2");
  const id = await ask(rider, baseURL!, trip("rider1", "find"), trip("driver1", "offer"));

  // 403: a request from another site (CSRF).
  const csrf = await rider.context.request.post(`/api/matches/${id}`, {
    data: { action: "CANCEL" },
    headers: { Origin: "https://evil.example" },
  });
  expect(csrf.status()).toBe(403);

  // 404: another student's match, trip and feed, and a made-up id, all look the same.
  for (const url of [`/api/matches/${id}`, "/api/matches/not-a-real-id"]) {
    expect(
      (await post(other.context.request, baseURL!, url, { action: "CANCEL" })).status(),
    ).toBe(404);
  }
  expect(
    (
      await other.context.request.get(`/api/matches?tripId=${trip("rider1", "find")}`)
    ).status(),
  ).toBe(404);
  expect(
    (
      await post(
        other.context.request,
        baseURL!,
        `/api/trips/${trip("rider1", "find")}/status`,
        {
          status: "INACTIVE",
        },
      )
    ).status(),
  ).toBe(404);

  // 422: invalid input.
  expect(
    (
      await post(rider.context.request, baseURL!, `/api/matches/${id}`, {
        action: "HACK",
      })
    ).status(),
  ).toBe(422);
  expect(
    (await post(request, baseURL!, "/api/auth/login", { email: "x" })).status(),
  ).toBe(422);
  expect(await statusOf(id)).toBe("REQUEST_SENT");
  for (const p of [rider, other]) await p.context.close();
});

test("SECURITY 429: asking for codes too often is refused with Retry-After", async ({
  request,
  baseURL,
}) => {
  // A separate address, so this test's counter does not affect the others.
  const headers = { ...origin(baseURL!), "x-forwarded-for": "203.0.113.77" };
  let last;
  for (let i = 0; i < 61; i++)
    last = await request.post("/api/auth/resend", {
      data: { email: "someone@seecs.edu.pk" },
      headers,
    });
  expect(last!.status()).toBe(429);
  expect(Number(last!.headers()["retry-after"])).toBeGreaterThan(0);
  // Malformed requests count too (the limit comes before reading the body).
  const bad = await request.post("/api/auth/resend", { data: "not json", headers });
  expect(bad.status()).toBe(429);
});
