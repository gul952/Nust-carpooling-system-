# Deploying (Vercel Hobby, free)

I cannot reach Vercel from the build sandbox, so these steps are done once in the browser.

## Which address to use

Two Vercel projects are connected to this repository: `nust-carpooling-system` and
`nust-carpooling-system-dbzr`. Both build every push. **Use `https://nust-carpooling-system-dbzr.vercel.app`**: it is the live address named in `docs/LAUNCH.md`. Set `NEXT_PUBLIC_APP_URL` to the same address.

- **Production** is always the latest commit on `main`.
- **Preview** is every other branch (for example `resdesign`). Preview links never change what students see.
- Long links with random text, such as `nust-carpooling-system-dbzr-<random>-me-bacb.vercel.app`, are frozen snapshots of one push. They keep serving old code forever; do not bookmark them.
- Register, use "Forgot password" and log in on the **same** address. A second project can have its own environment variables and database, so an account made on one may not exist on the other.

## 1. Import the project

1. Sign in at https://vercel.com with GitHub (Hobby plan, no card).
2. **Add New → Project**, import `gul952/Nust-carpooling-system-`. Framework preset: Next.js. Leave build settings as they are.
3. `vercel.json` already sets the function region to Singapore (`sin1`) next to the Neon database.

## 2. Environment variables (Project → Settings → Environment Variables)

| Name                  | Value                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL`        | Neon **pooled** connection string (host contains `-pooler`), without `channel_binding=require` |
| `AUTH_SECRET`         | Any random string of 32+ characters (e.g. `openssl rand -base64 32`). Keep it private.         |
| `SMTP_HOST`           | `smtp.gmail.com`                                                                               |
| `SMTP_PORT`           | `465`                                                                                          |
| `SMTP_USER`           | `your-sender-address@gmail.com`                                                                |
| `SMTP_PASS`           | The Gmail **app password** (16 characters, no spaces)                                          |
| `EMAIL_FROM`          | `NUST Carpool <your-sender-address@gmail.com>`                                                 |
| `NEXT_PUBLIC_APP_URL` | Your Vercel URL, e.g. `https://nust-carpool.vercel.app`                                        |
| `ADMIN_EMAILS`        | Comma-separated NUST emails that should become admins                                          |
| `EXTRA_EMAIL_DOMAINS` | Optional, comma-separated extra allowed email domains                                          |

The database itself is migrated and seeded from GitHub (**Actions → DB · Deploy**), not from Vercel.

## Which Neon project is the real one

There are **two Neon accounts** in the team. The database the site and GitHub Actions use is the project **`carpool`** (Singapore, `aws-ap-southeast-1`, endpoint `ep-late-wildflower-…`), production branch. Another account has an **empty** project (`old-wind-…`, US East / Ohio, created 2026-11-22) that nothing connects to; opening that one is why "Neon shows no tables". Check the endpoint name: the region and the `ep-…` id must match the host in the `DATABASE_URL` you put in Vercel and in the GitHub secrets. `/api/health` reports `database.status`: `ok` (tables found), `no_tables` (connected to an empty database) or `unreachable`.

Branches in `carpool`: `production` (live), `backup-2026-12-15-before-fixes` (snapshot before the 2026-12-15 deploy, no compute), `testing-matching` (a copy with the 15 test accounts loaded; use it for previews and manual tests).

### Previews on the testing branch (recommended)

1. Neon → `carpool` → Branches → `testing-matching` → **Connect**: copy the pooled and the direct connection strings.
2. Vercel → project → Settings → Environment Variables: edit `DATABASE_URL` and untick **Preview** (keep Production). Add a new `DATABASE_URL` for **Preview only** with the testing branch's pooled string (and `DIRECT_URL` with the direct one).
3. Redeploy any preview. Production is untouched.

## 3. Check it

- Open `/api/health`: should return `"status":"ok"` with `"database":{"status":"ok","migrations":13,...}`.
- Register with a real NUST email and confirm the code email arrives.

## Free-tier limits to remember

Gmail about 500 emails a day; Neon free 0.5 GB and it sleeps when idle (first request after a pause is about a second slower); Vercel Hobby is for non-commercial use.

## Troubleshooting

**Production stays on an old commit.** Open the project on Vercel → Deployments → set the Branch filter to `main` and open the newest deployment. Its build log shows why. Things that have caused or can cause this:

- **Install scripts blocked.** Newer npm versions can skip dependency install scripts ("install scripts ... are not covered by `allowScripts`"). The database client (`src/generated`) must therefore be generated by the build itself. The `vercel-build` script in `package.json` does this (`prisma generate && next build`), and Vercel uses it instead of `build`. If it ever fails with `Can't resolve '@/generated/prisma/client'`, generation did not run.
- **Node version.** `package.json` pins `22.x` (the version used in testing and CI). In Vercel → Settings → General you can also set Node.js Version to 22.x.
- **Missing environment variables.** `DATABASE_URL`, `AUTH_SECRET` and the SMTP variables must be set for the **Production** environment (see above). A missing value fails at request time, not at build time.
- **Deployment limits.** Vercel Hobby allows a limited number of deployments per day. Every push to any branch counts, so avoid needless pushes.

**Failed deployments for the `ci-logs` branch.** The DB, OSM and email workflows save scrubbed copies of their logs to a `ci-logs` branch (they create it if it is missing; it was deleted after the final checks). It has no app, so Vercel cannot build it. It is excluded in `vercel.json` (`git.deploymentEnabled`) and by a `vercel.json` on that branch. To be certain, also set Vercel → Settings → Git → **Ignored Build Step** to _Run my Bash script_ with:

```
[ "$VERCEL_GIT_COMMIT_REF" != "main" ]
```

(exit code 0 skips the build, so only `main` is built.)
