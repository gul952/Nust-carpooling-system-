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
