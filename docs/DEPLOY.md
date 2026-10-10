# Deploying (Vercel Hobby, free)

I cannot reach Vercel from the build sandbox, so these steps are done once in the browser.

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
| `SMTP_USER`           | `carpool000@gmail.com`                                                                         |
| `SMTP_PASS`           | The Gmail **app password** (16 characters, no spaces)                                          |
| `EMAIL_FROM`          | `NUST Carpool <carpool000@gmail.com>`                                                          |
| `NEXT_PUBLIC_APP_URL` | Your Vercel URL, e.g. `https://nust-carpool.vercel.app`                                        |
| `ADMIN_EMAILS`        | Comma-separated NUST emails that should become admins                                          |
| `EXTRA_EMAIL_DOMAINS` | Optional, comma-separated extra allowed email domains                                          |

The database itself is migrated and seeded from GitHub (**Actions → DB · Deploy**), not from Vercel.

## 3. Check it

- Open `/api/health`: should return `{"status":"ok"}`.
- Register with a real NUST email and confirm the code email arrives.

## Free-tier limits to remember

Gmail about 500 emails a day; Neon free 0.5 GB and it sleeps when idle (first request after a pause is about a second slower); Vercel Hobby is for non-commercial use.
