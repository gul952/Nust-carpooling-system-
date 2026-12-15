# Security (Part 14)

What protects students, how it is checked, and what is **not** covered. Plain language first, details after.

## What is protected, and how

| Concern                                | Control                                                                                                                                                                                                   | Checked by                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Only NUST students get in              | NUST email domain check, emailed 6-digit code (5 wrong tries, 60 s cooldown, 5 codes an hour per email), ID card read in the browser                                                                      | `auth.test.ts`                                                        |
| Forgetting a password                  | Emailed 6-digit code (15 minutes, 5 tries, once), answers that never reveal whether an account exists, all sessions signed out after a reset, a notice email, its own rate limits                         | `password-reset.test.ts`, live run                                    |
| Guessing passwords                     | Passwords hashed with scrypt; **rate limits** (below); the same wrong-password message whether or not the email exists                                                                                    | `rate-limit.test.ts`, live run                                        |
| Stolen or forged sessions              | Random session token, only its hash is stored; cookie is `HttpOnly`, `Secure`, `SameSite`; logging out or an admin removing a student deletes the session                                                 | `auth.test.ts`, `admin.test.ts`                                       |
| Cross-site request forgery             | Every state-changing API call must come from our own site (`Origin` check inside `apiRoute`)                                                                                                              | `audit.test.ts` (no route can skip it), live run                      |
| A student reaching another's data      | Every API route needs a signed-in student, the student id **always comes from the session**, never from the request, and other people's trips and matches answer 404                                      | `audit.test.ts`, `requests.test.ts`, `admin.test.ts`                  |
| Seeing who someone is too early        | Names, emails, exact times, trip details and fare ranges appear only after both accept; map pins and custom place names are **never** shown to other students; anonymous cards are built from a whitelist | `matches.test.ts`, `requests.test.ts`, `examples.test.ts`, live scans |
| Admin powers misused                   | Every admin function checks the role itself; admin pages and layout check too; admins cannot change themselves or other admins; every action is logged; the admin never forces a match                    | `admin.test.ts`, `audit.test.ts`                                      |
| Clickjacking, sniffing, form hijacking | Security headers on every response (see below)                                                                                                                                                            | `headers.test.ts`, live run                                           |
| Cached private data                    | Every read API answers with `Cache-Control: private, no-store`                                                                                                                                            | `audit.test.ts`                                                       |
| Bad input                              | Every request body is validated (zod) with length and range limits; all database access goes through Prisma (parameterised), including the search boxes                                                   | validation tests, admin SQL-text test                                 |
| Vulnerable libraries                   | `npm audit` run; see "Dependencies"                                                                                                                                                                       | manual, repeat before launch                                          |

## Rate limits

Counters live in the database (`RateLimitBucket`), so they hold across all serverless instances. Keys are salted hashes: the table never holds a raw address or email. If the table cannot be reached the limiter **lets the request through** and logs it (availability for real students matters more than a counter).

| Rule                       | Limit               | Counts                                                              |
| -------------------------- | ------------------- | ------------------------------------------------------------------- |
| Login, one address + email | 8 per 15 minutes    | **Wrong passwords only.** A successful login clears it              |
| Login, one email anywhere  | 40 per hour         | Wrong passwords only (slow, spread-out attacks)                     |
| Login, one address         | 300 per 15 minutes  | Every attempt (floods; generous because a campus shares an address) |
| Registration, one address  | 60 per hour         | Every attempt                                                       |
| Code check, one address    | 300 per 15 minutes  | Every attempt (each code also allows only 5 tries)                  |
| Resend code, one address   | 60 per hour         | Every attempt (each email also has its own cooldown and hourly cap) |
| Request match, one student | 40 per hour         | Every request                                                       |
| Accept / decline / cancel  | 120 per hour        | Every press                                                         |
| Admin actions, one admin   | 300 per hour        | Every action                                                        |
| Other changes, one student | 300 per hour        | Trips, profile and settings (create, edit, delete, pause, toggles)  |
| Match feed and Requests    | 600 per hour        | Each read (the feed runs the matching engine)                       |
| Forgot password, address   | 60 per hour         | Every ask                                                           |
| Forgot password, one email | 10 per hour         | Every ask, from anywhere                                            |
| Reset with code, address   | 300 per 15 minutes  | Every attempt (each code also allows only 5 tries)                  |
| Health, "who am I", logout | 3000 per 15 minutes | Every request, per address (only stops floods)                      |

Every limit is checked **before the request body is read**, so malformed or oversized requests are counted too. Admin routes check the administrator role first (**403** for a student, before any input is looked at), then the limit, then the body. `src/lib/security/audit.test.ts` fails CI if a route skips any of this. Place search has no API route: the browser asks OpenStreetMap directly, one search per button press.

A blocked request gets HTTP 429, the message "Too many attempts. Please wait a little and try again.", `retryAfterSeconds` in the body and a `Retry-After` header. An attacker hammering one student's email from their own address cannot stop that student logging in from a different address.

**Trade-off:** someone who knows a student's email can make _that email_ refuse logins from _the attacker's own address_ and, with enough attempts spread over many addresses, cap that email at 40 wrong tries an hour. They cannot lock the real student out of a correct password from a fresh address until the 40 are used. This is the usual balance between brute force and lock-out abuse.

## Headers (every response)

`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera and location for this site only, no microphone or payments), `Strict-Transport-Security`, and a **safe-subset** `Content-Security-Policy`: `frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`. The `X-Powered-By` banner is removed.

## Dependencies

On 2026-12-15 Next.js was updated to **16.5.1** and Prisma to **7.10.1**, and `npm audit fix` updated `cross-spawn` (a critical Windows-only advisory, build tooling). `npm audit --omit=dev` now lists **3 high** findings, all the same `effect` package inside Prisma's command-line config loader (`prisma` > `@prisma/config` > `effect`, a ReDoS in a schema feature we never call). It runs only when a developer or CI runs `prisma` commands, never in the deployed site; the only fix today is a breaking Prisma downgrade, so it is accepted and should be re-checked when Prisma 7.11 ships.

## Checked on 2026-12-15 (prompt 1 review)

- **Secrets:** all 151 commits on every branch (including `ci-logs`) searched for GitHub tokens, Neon passwords (`npg_`), connection strings with passwords, SMTP and auth secrets, private keys and cloud keys. Nothing real found: only the documented throw-away local values (`postgres:postgres@127.0.0.1`, `postgres:shadow@localhost`). Old `ci-logs` history still shows the production Neon **host name** (no password).
- **Vercel:** no variable starts with `NEXT_PUBLIC_`, so no secret can reach the browser bundle (the only `NEXT_PUBLIC_` name in the code is the public site address). Every variable is set for "Production and Preview", which means **preview deployments use the production database**; see `docs/DEPLOY.md` for moving previews to the `testing-matching` Neon branch. `NEXT_PUBLIC_APP_URL` is not set on Vercel (the code falls back safely, but set it).
- **Neon (production branch):** 13 of 13 migrations applied, 3 real students, **no test accounts**. One role (`neondb_owner`), which the app also uses: a separate least-privilege role for the app is recommended. No IP allow-list (free plan). Password hashes are scrypt, codes and session tokens are stored hashed; no plain-text secrets in the tables.

## Checked on 2026-12-15 (security pass)

- **Every API route is now rate limited**, including the three that were left open before (`/api/health`, `/api/auth/me`, `/api/auth/logout`). The audit test no longer has an exception list for rate limits or for the `apiGet` wrapper.
- Each route was read again: every non-public route gets the student from the session (never from the body), trips and matches are looked up together with the owner's id, admin routes check the role before reading input, and every body goes through a zod schema.
- Live site probed without signing in: protected reads answer 401, writes without our origin answer 403, `/.env` and `/.git/config` are 404, and the browser JavaScript holds no connection string, Neon host or SMTP/auth secret.
- gitleaks over all 269 commits on every branch and every pull request head found nothing; PR descriptions and comments hold no secrets either. The production Neon host name still appears in old `ci-logs` logs (no password); deleting that branch removes it.

## Not covered, on purpose or not yet

- **No strict script policy (CSP `script-src`).** The in-browser ID scan and the map load scripts, workers and images from other hosts; a strict policy must be tested in real browsers first, so it was not guessed.
- **No CAPTCHA.** Rate limits and the emailed code are the only bot controls. If sign-up abuse appears, add one then.
- **Unverified in real browsers or on phones:** the camera permission prompt for the ID scan, the map, and every page layout.
- **Two-factor login** is not part of the plan and does not exist.
- **Admin accounts** are only as safe as the admin's own password and the `ADMIN_EMAILS` setting; keep that list short.
- **Account takeover of a NUST mailbox** is out of our hands: whoever controls the NUST email can register as that student.

## If something goes wrong

Remove a student (Admin, Profiles): they are signed out at once and all their matches are cancelled. Rotate the secrets in `docs/LAUNCH.md`. The `AdminAction` table shows what an administrator did.
