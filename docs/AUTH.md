# Authentication

## Flow

1. `/register`: scan ID (optional, in the browser) → confirm name, department, batch → gender, degree level, NUST email, password.
2. `POST /api/auth/register` creates an **unverified** student and emails a 6-digit code. Re-registering with an unverified email overwrites the details.
3. `/verify`: `POST /api/auth/verify` checks the code, marks the email verified, and signs the student in.
4. `/login`: `POST /api/auth/login`. Unverified students are sent to `/verify`.
5. `POST /api/auth/logout`, `GET /api/auth/me` (own profile only), `POST /api/auth/resend`.

## Rules

| Rule                  | Value                                                                             |
| --------------------- | --------------------------------------------------------------------------------- |
| Allowed email domains | `nust.edu.pk` (+ subdomains), `seecs.edu.pk`, plus `EXTRA_EMAIL_DOMAINS`          |
| Password              | 10+ characters, at least one letter and one number; scrypt hash                   |
| Code                  | 6 digits, expires in 15 min, max 5 wrong attempts, new code invalidates old       |
| Resend                | 60 s cooldown, max 5 codes per hour                                               |
| Session               | 30 days, cookie `nc_session` (`HttpOnly`, `SameSite=Lax`, `Secure` in production) |
| Removed accounts      | Cannot log in; sessions stop working                                              |
| Inactive accounts     | Can log in (inactive only pauses carpool matching)                                |

## Security notes

- Mutating routes require a same-origin `Origin` header.
- Login returns the same error for a wrong password and an unknown email, and runs a hash comparison either way.
- Resend never reveals whether an email has an account.
- Code hashes use `AUTH_SECRET`: changing it invalidates outstanding codes (sessions are unaffected).
- Not yet in place: rate limiting on login/registration (Part 14).

## Code map

`src/lib/auth/service.ts` (all logic, takes injected db/mailer/clock) · `password.ts` · `tokens.ts` · `validation.ts` · `http.ts` · `session-cookie.ts` · `src/lib/nust-email.ts` · `src/lib/id-ocr.ts` · `src/lib/mailer.ts` · `tests/integration/auth.test.ts`.

## Dev without email

With no SMTP settings and `NODE_ENV=development`, verification codes are printed in the server log instead of emailed. In production missing SMTP settings is an error.

## Forgot password

Pages `/forgot-password` and `/reset-password`; API `POST /api/auth/forgot` and `POST /api/auth/reset`; code in `src/lib/auth/password-reset.ts`. The "Forgot your password?" link is on the login page.

1. The student enters their NUST email. The answer is **always the same** ("if an account exists, a code is on its way"): for an unknown email, an unverified account or a removed one nothing is sent, and the email itself is sent **after** the reply, so neither the words nor the timing show whether an account exists.
2. A 6-digit code arrives by email. It is stored only as a hash (tied to the email and to "password reset", so a sign-up code can never work here), lasts 15 minutes and allows 5 wrong tries. A new code replaces the old one. Asking again within 60 seconds, or more than 5 times an hour, quietly does nothing. A failed send does not use up the allowance.
3. The student enters the code and a new password (the same rules as sign-up: at least 10 characters with a letter and a number). The code works **once**; two simultaneous attempts change the password once.
4. On success the student is **signed out everywhere** (every session is deleted), their old failed-login count is cleared, and they get an email saying the password was changed.

Rate limits on top: asking is limited per address (60 an hour) and per email (10 an hour, counted for any email so it looks the same), and resetting per address (300 per 15 minutes). Tests: `tests/integration/password-reset.test.ts` (14).
