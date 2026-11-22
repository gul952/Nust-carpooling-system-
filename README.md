# NUST Carpool

A NUST-exclusive, ID-verified carpool **matching** platform. Students offer rides, find rides, or do both, for regular commutes and one-time events. Matches stay anonymous until both sides accept.

See [`docs/SPEC.md`](docs/SPEC.md) for the full rules, [`PROGRESS.md`](PROGRESS.md) for build status, and [`DECISIONS.md`](DECISIONS.md) for why things are the way they are.

## Stack (all free, no card)

Next.js · TypeScript · Tailwind · Postgres (Neon) + Prisma · Leaflet + OpenStreetMap · Tesseract.js · Vitest · Vercel Hobby · Gmail SMTP

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in later parts as needed
npm run dev                  # http://localhost:3000
```

## Scripts

| Command             | What it does                    |
| ------------------- | ------------------------------- |
| `npm run dev`       | Start the dev server            |
| `npm test`          | Run unit tests                  |
| `npm run e2e`       | Run the browser tests           |
| `npm run typecheck` | TypeScript check                |
| `npm run lint`      | ESLint                          |
| `npm run format`    | Prettier                        |
| `npm run check`     | Typecheck + lint + test + build |

## Database

Postgres on Neon. See [`docs/DATABASE.md`](docs/DATABASE.md). Migrations and seeding run from the **Actions** tab (_DB · Deploy_), using the `DATABASE_URL` and `DIRECT_URL` repository secrets.

## Data attribution

Place coordinates: (c) [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available under the Open Database License (ODbL). Maps shown in the app (Leaflet with OpenStreetMap tiles) must keep the OpenStreetMap attribution visible.

## Using it

Students register with a NUST ID and email, say whether they offer or find rides, create a regular or one-time trip, and see anonymous matches. One side requests, the other accepts, and that confirms the carpool and reveals both profiles. Administrators (emails in `ADMIN_EMAILS`) search profiles and send pairings that both students must accept. Details: [`docs/REQUESTS.md`](docs/REQUESTS.md), [`docs/DASHBOARD.md`](docs/DASHBOARD.md), [`docs/ADMIN.md`](docs/ADMIN.md).

## Maps and places

Maps, place search and many place names are (c) OpenStreetMap contributors, ODbL (<https://www.openstreetmap.org/copyright>). See [`docs/LOCATIONS.md`](docs/LOCATIONS.md).

## Security and launch

[`docs/SECURITY.md`](docs/SECURITY.md) explains the protections and what is not covered. [`docs/LAUNCH.md`](docs/LAUNCH.md) is the checklist to go live.

## Authentication

See [`docs/AUTH.md`](docs/AUTH.md). Deployment steps and environment variables: [`docs/DEPLOY.md`](docs/DEPLOY.md).
