# Requests and reveal (Part 10)

Code: `src/lib/matching/status.ts` (rules, pure), `requests.ts` (database actions), `reveal.ts` (what each student sees), `src/lib/notify.ts` (emails). API: `POST /api/matches/request`, `POST /api/matches/[id]`, `GET /api/requests`. Pages: the **Request match** button on `/matches` and the `/requests` page.

## The flow

1. Student A presses **Request match** on an anonymous card. The browser names only two trips. The server loads both from the database and runs the engine again; if the engine would not show that pair (wrong gender, paused trip, full ride, no fare overlap, ...) the answer is a plain 404.
2. A `Match` row is created: `REQUEST_SENT`, source `STUDENT_REQUESTED`, A's side already accepted. Student B gets one email that does **not** name A.
3. B sees an anonymous card under **Waiting for your reply** and can **Accept** or **Decline**. A sees it under **Waiting for them** and can **Withdraw**.
4. B accepts: `MUTUALLY_ACCEPTED`. Both now see each other's profile. Both get one email.
5. The student offering the ride presses **Confirm carpool** once the details are agreed by email: `CONFIRMED`, and **one seat is taken in the same transaction** (a ride with no seats left refuses with `FULL`).
6. Either student can **Cancel** an open or accepted match. Cancelling a confirmed carpool gives the seat back, never above the trip's total.

If both students press Request at the same time, the second press counts as accepting, so the pair ends `MUTUALLY_ACCEPTED`. A double click makes one request, not two (the database has a unique pair constraint and the code retries on a collision).

## Status rules (`status.ts`)

| Status              | Meaning                                                                         |
| ------------------- | ------------------------------------------------------------------------------- |
| `REQUEST_SENT`      | A student started it; the requester has accepted, the other has not             |
| `PENDING`           | Created by the admin (Part 12): neither side has accepted yet                   |
| `SYSTEM_SUGGESTED`  | Reserved for system suggestions that become rows                                |
| `MUTUALLY_ACCEPTED` | Both accepted; profiles are visible                                             |
| `CONFIRMED`         | The provider confirmed; a seat is taken                                         |
| `DECLINED`          | The recipient said no. Final: hidden from both feeds, cannot be requested again |
| `CANCELLED`         | Withdrawn or ended. Final                                                       |

Only the recipient declines; only the requester withdraws; only the provider confirms. A student who is not part of a match gets the same 404 whether the match exists or not. The database independently refuses `MUTUALLY_ACCEPTED` or `CONFIRMED` without both acceptance times.

## What is revealed

Before both accept: the anonymous card from Part 9 and nothing else. After: name, university email (with a "contact via university email" link), department, batch, degree level, trip type, direction, the **exact** times, the general areas, vehicle and seats.
**Never shown, even after reveal:** fares, map pins, custom place names. The exact pickup point and the fare are agreed by email (plan sections 41 and 42).

## Emails (Gmail allows about 500 a day)

Only match events: request received, both accepted, confirmed, and cancelled (only when an accepted or confirmed match ends). Nothing for decline or withdrawal. The wording never names the other student. A failed or unconfigured mailer is logged and never breaks the action (unlike the verification mailer, which must succeed).

## Tests

`status.test.ts`: every rule plus a grid over every status, action and actor (privacy gate, closed matches never reopen, strangers always refused). `tests/integration/requests.test.ts`: the whole flow against a real Prisma client, the double click, simultaneous requests, server-side re-checks, seats (taken once, returned, never beyond the total, full ride), privacy scans before and after reveal, and email events. Changing the gate on purpose makes tests fail (checked).
