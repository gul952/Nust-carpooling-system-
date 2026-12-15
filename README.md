# NUST Carpool

A NUST-exclusive, ID-verified carpool **matching** platform (CS344 Web Engineering group project).
Students offer rides, find rides, or do both, for regular weekly commutes and one-time events.
Matches stay **anonymous until both sides accept**; then names and university emails are revealed
so the two students can agree the details.

- **Live site:** <https://nust-carpooling-system-dbzr.vercel.app>
- **Repository:** `gul952/Nust-carpooling-system-` (branches: `main` = production, `resdesign`, plus one branch per pull request)
- **Group:** CS344: Fatima Nisar, Gulwarina Muska Saleem, Zahra Abbas

| Read next                                    | What it is                                                   |
| -------------------------------------------- | ------------------------------------------------------------ |
| [`docs/SPEC.md`](docs/SPEC.md)               | The requirements (condensed SRS) every feature is traced to  |
| [`PROGRESS.md`](PROGRESS.md)                 | What was built, part by part, and how it was verified        |
| [`DECISIONS.md`](DECISIONS.md)               | 150+ numbered design decisions with the reason for each      |
| [`docs/SECURITY.md`](docs/SECURITY.md)       | Protections, rate limits, headers and what is _not_ covered  |
| [`docs/TESTING.md`](docs/TESTING.md)         | The 15 fake test students and how to try every matching rule |
| [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) | Lighthouse results and the improvements made                 |

## Features

- **Registration with ID scan:** the NUST ID card is read **in the browser** (Tesseract.js); the photo is never uploaded. A 6-digit code emailed to the NUST address verifies the account.
- **Trips:** regular (per-day grid with time and flexibility) or one-time event; pickup and drop-off by sector, map pin or custom place; vehicle, seats and a private fare range.
- **Matching engine:** hard filters (same gender, seats, fare overlap, direction, event date) then a weighted score (location, time, destination, vehicle, fare) with a plain-language explanation.
- **Anonymous cards, request / accept workflow:** one side requests, the other accepts, and that confirms the carpool, takes a seat and reveals both profiles.
- **Dashboards and Admin:** per-role dashboards; admins search profiles, deactivate/remove (soft), and send pairings that both students must accept.
- **Public pages:** Home, How it works, Log in, Register, Forgot password.

## Tech stack

Next.js 16.5 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · PostgreSQL on Neon · Prisma 7 (`@prisma/adapter-pg`, `pg`) · Zod 4 · Nodemailer (Gmail SMTP) · Leaflet + OpenStreetMap · Tesseract.js · Geist font package · Vitest · Playwright · PGlite (in-memory Postgres for tests) · ESLint · Prettier · GitHub Actions · Vercel.

## Setup and run (local)

**Requirements:** Node.js 22.x, npm, and a free [Neon](https://neon.tech) Postgres project (or any Postgres 15+).

```bash
# 1. Install dependencies (also runs `prisma generate` via postinstall)
npm install

# 2. Create your environment file and fill it in (see the table below)
cp .env.example .env.local

# 3. Create the tables: applies all 13 migrations in prisma/migrations
npx prisma migrate deploy

# 4. Seed reference data: 20 departments and 179 places (75 sectors, 6 gates, 16 departments, 82 landmarks)
npm run db:seed

# 5. (Optional) add 15 fake, verified test students so you can try matching immediately
#    Paste docs/test-accounts/seed.sql into the Neon SQL Editor and run it. See docs/TESTING.md.

# 6. Start the site
npm run dev            # http://localhost:3000
```

> `prisma migrate deploy` and the seed read `DIRECT_URL` (falling back to `DATABASE_URL`).
> If `prisma generate` cannot download its engine in a locked-down network, run it from a normal
> connection once; the generated client lands in `src/generated` (git-ignored).

### Environment variables

Copy `.env.example` to `.env.local`. **Real values go only in `.env.local` / Vercel / GitHub Secrets, never in the repository.**

| Variable                | Required           | Meaning                                                      |
| ----------------------- | ------------------ | ------------------------------------------------------------ |
| `DATABASE_URL`          | yes                | Neon **pooled** connection string (used by the running app)  |
| `DIRECT_URL`            | for migrate / seed | Neon **direct** connection string                            |
| `AUTH_SECRET`           | yes                | 32+ character random string (`openssl rand -base64 32`)      |
| `SMTP_HOST`/`SMTP_PORT` | for email          | `smtp.gmail.com` / `465`                                     |
| `SMTP_USER`/`SMTP_PASS` | for email          | Dedicated Gmail account and its 16-character App Password    |
| `EMAIL_FROM`            | for email          | Sender shown on emails                                       |
| `NEXT_PUBLIC_APP_URL`   | yes                | Public site address (email links, robots.txt, link previews) |
| `ADMIN_EMAILS`          | optional           | Comma-separated NUST emails that become admins               |
| `EXTRA_EMAIL_DOMAINS`   | optional           | Extra allowed email domains                                  |

Without `SMTP_*` the site still runs and you can log in; registering and "forgot password" then say the email could not be sent.

## Test accounts

Registration needs a real NUST mailbox, so for demos and marking use the **15 pre-verified fake students** in [`docs/test-accounts/seed.sql`](docs/test-accounts/seed.sql) (addresses `<name>@carpool-test.seecs.edu.pk`, a domain that does not exist, so no email can reach anyone).

| Log in as                                     | Role / what it shows                       |
| --------------------------------------------- | ------------------------------------------ |
| `driver1@carpool-test.seecs.edu.pk`           | Provider, G-13/1, Mon to Fri, 3 seats      |
| `rider1@carpool-test.seecs.edu.pk`            | Seeker, G-13/2: matches Gul 94%, Aisha 90% |
| `either1@carpool-test.seecs.edu.pk`           | "Either" student: provider and seeker tabs |
| `event1` / `event2@carpool-test.seecs.edu.pk` | One-time event pair (Career Fair)          |
| `new@carpool-test.seecs.edu.pk`               | Fresh account: first-time setup screen     |

Shared test password: `Test-Carpool-2026!` (these are throw-away demo accounts; remove them with `docs/test-accounts/cleanup.sql`). No admin test account is shipped; put your own NUST email in `ADMIN_EMAILS`. To try the admin pages locally with a test account, run this once against your local database and log in again:

```sql
UPDATE "Student" SET role = 'ADMIN' WHERE email = 'event3@carpool-test.seecs.edu.pk';
```

The full "who is who" table is in [`docs/TESTING.md`](docs/TESTING.md).

## Scripts

| Command                                       | What it does                                                        |
| --------------------------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                                 | Development server                                                  |
| `npm run build` / `npm start`                 | Production build and server                                         |
| `npm test`                                    | **Unit + integration tests** (Vitest, in-memory Postgres, no setup) |
| `npm run test:coverage`                       | Same, with coverage                                                 |
| `npm run e2e:install` then `npm run e2e`      | **Browser tests** (Playwright) against a throw-away database        |
| `npm run typecheck` / `lint` / `format:check` | Static checks (all run in CI)                                       |
| `npm run check`                               | typecheck + lint + test + build                                     |
| `npm run db:seed`                             | Seed departments and places                                         |
| `npm run db:validate`                         | Validate `schema.prisma`                                            |

## Testing

```bash
npm test          # 50 test files, 764 tests (matching engine, auth, requests, privacy, admin, migrations, security audit, health check)
npm run e2e       # 68 browser tests (+4 screenshot-capture specs skipped unless GUIDE=1): log in, sessions, match, request, accept, races for the last seat, admin pairing, error statuses, phone layout
```

Integration tests run a real Prisma client over an in-memory Postgres (PGlite), so no external database is needed. CI (`.github/workflows/ci.yml`) runs format check, typecheck, lint, tests and build on every push and pull request.

## Deployment (Vercel + Neon)

1. Import the GitHub repository in Vercel (framework preset Next.js; build command is `vercel-build`, which runs `prisma generate && next build`).
2. Add the environment variables above (Project > Settings > Environment Variables). Set `NEXT_PUBLIC_APP_URL` to the Vercel address.
3. Migrate and seed Neon from GitHub: **Actions > "DB · Deploy (migrate + seed)" > Run workflow**. It uses the `DATABASE_URL` and `DIRECT_URL` repository secrets. Read the result in the run's log on the Actions tab (the workflow also saves a scrubbed copy to a `ci-logs` branch, which it creates if it is missing).
4. Check `/api/health` returns `"status":"ok"` and `"database":{"status":"ok","migrations":13,...}`. `no_tables` means the site is connected to an empty database (wrong Neon project or branch); see [`docs/DEPLOY.md`](docs/DEPLOY.md).

`vercel.json` pins the function region to Singapore (`sin1`) next to the Neon database. `main` is production; every other branch gets a preview deployment. Full steps and troubleshooting: [`docs/DEPLOY.md`](docs/DEPLOY.md); go-live checklist: [`docs/LAUNCH.md`](docs/LAUNCH.md).

## Security note: no secrets are committed

No passwords, API keys, tokens or connection strings are stored in this repository. `.env*` files are git-ignored; only `.env.example` (empty values) is committed; production secrets live in Vercel and GitHub Actions secrets, and CI logs are scrubbed of connection strings before they are published. A scan of the repository for connection strings, tokens, private keys and `KEY=value` assignments found only throw-away local test values (`postgres:postgres@127.0.0.1`, an in-memory test database). Security measures are described in [`docs/SECURITY.md`](docs/SECURITY.md).

## Libraries and credits

| Library                                                                                          | Used for                                               | Licence                             |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | ----------------------------------- |
| [Next.js](https://nextjs.org), [React](https://react.dev)                                        | Framework, routing, server-side rendering, API routes  | MIT                                 |
| [TypeScript](https://www.typescriptlang.org)                                                     | Type safety                                            | Apache-2.0                          |
| [Tailwind CSS](https://tailwindcss.com)                                                          | Styling                                                | MIT                                 |
| [Prisma](https://www.prisma.io) + `@prisma/adapter-pg`, [`pg`](https://node-postgres.com)        | ORM, migrations, parameterised queries                 | Apache-2.0 / MIT                    |
| [Neon](https://neon.tech)                                                                        | Hosted PostgreSQL                                      | service                             |
| [Zod](https://zod.dev)                                                                           | Server-side input validation                           | MIT                                 |
| [Nodemailer](https://nodemailer.com)                                                             | Sending verification and match emails (Gmail SMTP)     | MIT-0                               |
| [Leaflet](https://leafletjs.com)                                                                 | Interactive map                                        | BSD-2-Clause                        |
| [OpenStreetMap](https://www.openstreetmap.org/copyright)                                         | Map tiles, place coordinates, place search (Nominatim) | ODbL (c) OpenStreetMap contributors |
| [Tesseract.js](https://tesseract.projectnaptha.com)                                              | In-browser OCR of the NUST ID card                     | Apache-2.0                          |
| [Geist](https://vercel.com/font)                                                                 | Font package                                           | OFL                                 |
| Newsreader and Libre Franklin                                                                    | Self-hosted web fonts (`src/app/fonts`)                | OFL                                 |
| [Vitest](https://vitest.dev), [Playwright](https://playwright.dev), [PGlite](https://pglite.dev) | Unit, integration, browser tests, in-memory Postgres   | MIT / Apache-2.0                    |
| ESLint, Prettier                                                                                 | Linting and formatting                                 | MIT                                 |
| [Vercel](https://vercel.com), GitHub Actions                                                     | Hosting, CI/CD                                         | service                             |

Map data attribution: (c) [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. The attribution is kept visible wherever a map is shown.

## Use of AI tools

We used an AI coding assistant (Claude, by Anthropic) throughout development. It wrote code, tests and documentation in numbered parts (see `AGENTS.md` and `PROGRESS.md`); the team decided what to build, tried each part, gave feedback and committed the result. This is visible in the history and we have left it as it is:

- 13 commits show **Claude** as the author, including the two that wrote this section. They include the step sidebar and first-time tour, the final UX pass (menu badges, live requests, undo, contact, fare and match filters), the sidebar refresh fixes, the Show button on password fields, rate limits on the last three open routes, the `.env.local` fix for migrations and the seed, and documentation and performance updates.
- Other commits that the assistant helped with end in a `Co-Authored-By: Claude` line.

Every change was checked with the unit, integration and browser tests in this repository and by hand in the browser before it was merged. Each team member is responsible for being able to explain the code that was submitted.
