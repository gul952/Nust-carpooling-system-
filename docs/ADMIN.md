# Admin (Part 12)

Code: `src/lib/admin/service.ts` (all rules), `src/lib/admin/guard.ts` (page check), API `POST /api/admin/students/[id]` and `POST /api/admin/matches`, pages under `src/app/(app)/admin/`. No migration: `Student.role`, `AccountStatus.REMOVED`, `removedAt`, `Match.source = ADMIN_CREATED` and the `AdminAction` audit table already existed.

## Who is an admin

An account whose email is in the `ADMIN_EMAILS` environment variable (comma-separated). The role is applied when the email is **verified**, and also at **login**, so adding an email to the variable later works the next time that person logs in. Nobody can make themselves admin from the website.

## Access

Every function in `service.ts` begins with `assertAdmin`, so a page that forgot its check still cannot read or change anything. The admin layout and every admin page also check the session. A signed-out visitor is sent to login; a student sees an ordinary "not found" page with no admin menu. The API answers a student with 403.

## Pages

| Page                   | What it does                                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin`               | Counts of students (active, inactive, removed), active trips, and requests by status                                                                      |
| `/admin/profiles`      | Search by name or email, department, batch, degree, gender, status, Offer/Find/Either, vehicle, trip type and sector or place. 25 per page                |
| `/admin/profiles/[id]` | Identity, status, trips with schedule, general areas, vehicle, seats and fare range; Deactivate, Remove, Restore; "use in manual pairing" on active trips |
| `/admin/suggestions`   | The strongest pairs among all active trips (70% or more), best first, with their request status and **Send request to both**                              |
| `/admin/pairs`         | Pick one ride offer and one ride request, see the engine's score and explanation (or why they cannot match), and send                                     |
| `/admin/matches`       | Every request and match, filtered by status, with who started it                                                                                          |

Search and pairing use plain GET forms, so they work without JavaScript. The dashboard shows an "Open the admin area" link to admins only.

## Deactivate, remove, restore

- **Deactivate** sets the account to inactive. Their trips are untouched; they simply are not matched. (The student can switch availability back on themselves.)
- **Remove** is soft: nothing is erased. The student is signed out and cannot log in; their active trips are paused; every open or accepted match is cancelled and a confirmed carpool gives its seat back; the other student of an accepted or confirmed match gets a "cancelled" email.
- **Restore** brings a removed account back as **inactive**, so the student chooses when to appear again.
- An admin cannot change their own account or another admin's. Every action writes an `AdminAction` row (who, whom, what, from and to).

## Sending a pairing

The admin never forces a match. Sending creates a request with source `ADMIN_CREATED` and status `PENDING`, with **neither** side accepted. Both students get one email ("you were suggested as a potential carpool match") that does not name the other. Each sees an anonymous card and can accept or decline; profiles are revealed only after both accept, exactly as for a student request (`docs/REQUESTS.md`).

Only pairs the engine accepts can be sent (so a man and a woman, a full ride or non-overlapping fares are refused with the reason). A pair that already has a request, or that was declined or cancelled, is not sent again. Two admins clicking together create one request.

## Privacy for admins

An admin sees names, emails and fare ranges (needed to review and to understand scores) but **never** exact map points, custom place names or password hashes.

## Tests

`tests/integration/admin.test.ts` (20): every function refuses a student, a missing actor and a forged role; each search filter, paging, bad and SQL-looking input; the profile view; deactivate, soft remove (sessions, trips, matches, seat, email, audit), restore, and the self and admin guards; suggested pairs (same gender only, never a student with themselves, existing status shown, declined hidden); previews with reasons; sending (pending, nobody accepted, emails, anonymous cards, one acceptance is not enough, double send, simultaneous send); overview and lists. Disabling the admin check, or letting a send mark both sides accepted, makes tests fail (checked). One more test in `auth.test.ts` covers promotion at login. Live over HTTP with an admin and three students: access matrix, 403 and 401 and cross-site refusals, search, suggestions, preview, send, answer, reveal, deactivate, remove (old session dead, login refused), restore, audit rows.
