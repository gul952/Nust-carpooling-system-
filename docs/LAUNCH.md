# Launch checklist

Go through it top to bottom. Items marked **owner** need the owner's accounts.

## 1. Database

- [ ] **owner:** Run the Actions workflow **DB · Deploy** so the newest migration (`add_rate_limit_bucket`) reaches Neon. Until it runs the app still works (the rate limiter lets requests through when its table is missing, and logs it), but limits are not enforced.
- [ ] The migrations `add_rate_limit_bucket` and `add_password_reset` must both be applied. Until `add_password_reset` is, "Forgot password" cannot store a code (it fails quietly for the student).
- [ ] After the run, read the scrubbed log on the `ci-logs` branch: it should say the migrations applied and the drift check passed.

## 2. Vercel settings (Production environment) — **owner**

| Variable              | Value                                                                          |
| --------------------- | ------------------------------------------------------------------------------ |
| `DATABASE_URL`        | Neon **pooled** connection string                                              |
| `DIRECT_URL`          | Neon direct connection string (used by migrations)                             |
| `AUTH_SECRET`         | 32+ random characters, never reused elsewhere                                  |
| `SMTP_HOST`           | `smtp.gmail.com`                                                               |
| `SMTP_PORT`           | `465`                                                                          |
| `SMTP_USER`           | the Gmail address                                                              |
| `SMTP_PASS`           | the Gmail **app password** (without spaces)                                    |
| `EMAIL_FROM`          | `NUST Carpool <that address>`                                                  |
| `NEXT_PUBLIC_APP_URL` | the live address, for example `https://nust-carpooling-system-dbzr.vercel.app` |
| `ADMIN_EMAILS`        | comma-separated NUST emails of the administrators (keep it short)              |

After changing any variable, **redeploy** (Deployments, the latest one, Redeploy). Also set the project's **Ignored Build Step** to `[ "$VERCEL_GIT_COMMIT_REF" != "main" ]` so only `main` deploys.

Without the `SMTP_*` variables the site now still lets existing students log in, but nobody can register or get a code ("We could not send the verification email").

## 3. Secrets to rotate — **owner**

Anything ever pasted into a chat must be treated as exposed:

- [ ] GitHub token (create a new one, delete the old)
- [ ] Neon database password (then update the Vercel variables **and** the `DATABASE_URL` / `DIRECT_URL` GitHub Actions secrets)
- [ ] Gmail app password (then update `SMTP_PASS` in Vercel and the `SMTP_PASS` GitHub secret)
- [ ] `AUTH_SECRET` if it was ever shared (changing it signs everyone out)

## 4. Smoke test on the live site (two phones, two accounts of the same gender)

1. Register with a real NUST email; check the code arrives (and the spam folder).
2. Upload the ID card; check the name, department and batch it reads.
3. Choose Offer on one account and Find on the other; make a trip on each; activate both.
4. Open **Matches** on both: each should see the other, anonymous.
5. Request from one; check the other gets an email and sees it under **Requests**.
6. Accept: both see full profiles, the seat count drops, both get an email.
7. Cancel: the seat returns.
8. Log in as an administrator: Profiles, Suggested pairs, a manual pairing, Deactivate then Restore a test account.
9. A wrong password nine times in a row from one phone shows the "too many attempts" message; the other phone can still log in.
10. Open the site on a phone and check the map does not trap scrolling, and the trip form is usable.

## 5. Known limits to expect

- Gmail sends about 500 emails a day: only match events are emailed.
- Neon free and Vercel Hobby limits apply (see `docs/DEPLOY.md`); nothing here needs a card.
- Hostels are not in the place list; G-14/1-3 sector positions are estimates (`Place.verified = false`).
- There is no chat (by design). Forgot password sends a code to the NUST email.
- The visual design is plain until the owner's design is applied.

## 6. After launch

- Watch the Vercel Logs tab for the first days (look for red lines and "rate limiter unavailable").
- `npm audit --omit=dev` once a month; update patch versions only.
- Use Admin, Requests and matches to see what students are doing.
