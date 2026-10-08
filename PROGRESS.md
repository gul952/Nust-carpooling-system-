# Progress

Read this first at the start of every part. Update it at the end of every part.

**Repo:** gul952/Nust-carpooling-system- · **Branch:** main · **Commit style:** `part-N: description`

## Status

| Part | Scope                            | Status  |
| ---- | -------------------------------- | ------- |
| 0    | Foundation                       | ✅ Done |
| 1    | Database and seed data           | ⬜ Next |
| 2    | Registration and verification    | ⬜      |
| 3    | Student profile and account      | ⬜      |
| 4    | Trip wizard: basics and schedule | ⬜      |
| 5    | Location system                  | ⬜      |
| 6    | Vehicle, seats and fare          | ⬜      |
| 7    | Matching engine core             | ⬜      |
| 8    | Regular and event matching       | ⬜      |
| 9    | Anonymous cards and match feeds  | ⬜      |
| 10   | Request workflow and reveal      | ⬜      |
| 11   | Student dashboards               | ⬜      |
| 12   | Admin                            | ⬜      |
| 13   | Landing page and polish          | ⬜      |
| 14   | Security, testing and launch     | ⬜      |

## Part 0: Foundation (done)

- Next.js 16 (App Router, `src/`), TypeScript, Tailwind v4, ESLint.
- Vitest (`npm test`), Prettier (`npm run format`), Zod env validation (`src/lib/env.ts`).
- `src/config/app.ts`: plan constants (score weights 35/30/20/10/5, flexibility and radius options, enums, allowed email domains, NUST map centre).
- Design tokens in `src/app/globals.css` (brand blue, amber accent, dark mode). Fonts via the self-hosted `geist` package.
- `/api/health` endpoint, placeholder home page.
- GitHub Actions CI: format check, typecheck, lint, test, build.
- Docs: `docs/SPEC.md`, `DECISIONS.md`, `.env.example`.
- `npm run check` runs typecheck + lint + test + build locally.

## Next: Part 1 (Database and seed data)

Needs from the owner before starting:

1. A free Neon project (neon.tech, no card). Provide the pooled `DATABASE_URL` and direct `DIRECT_URL`, **or** say "no database yet" and Part 1 will ship schema, migrations and seeds that are tested locally and applied later.
2. Optional: corrections to seeded sector coordinates.

## Open items

- Sample email from a non-SEECS department (NBS, S3H, etc.) to confirm the email pattern in Part 2.
- Revoke the GitHub token shared in chat when the project is done.
