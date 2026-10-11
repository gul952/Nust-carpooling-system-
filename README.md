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
| `npm run typecheck` | TypeScript check                |
| `npm run lint`      | ESLint                          |
| `npm run format`    | Prettier                        |
| `npm run check`     | Typecheck + lint + test + build |

## Database

Postgres on Neon. See [`docs/DATABASE.md`](docs/DATABASE.md). Migrations and seeding run from the **Actions** tab (_DB · Deploy_), using the `DATABASE_URL` and `DIRECT_URL` repository secrets.

## Data attribution

Place coordinates: (c) [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available under the Open Database License (ODbL). Maps shown in the app (Leaflet with OpenStreetMap tiles) must keep the OpenStreetMap attribution visible.

## Authentication

See [`docs/AUTH.md`](docs/AUTH.md). Deployment steps and environment variables: [`docs/DEPLOY.md`](docs/DEPLOY.md).
