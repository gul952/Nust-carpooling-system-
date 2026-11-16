# Requests and reveal (Part 10)

Code: `src/lib/matching/status.ts` (rules, pure), `requests.ts` (database actions), `reveal.ts` (what each student sees), `src/lib/notify.ts` (emails). API: `POST /api/matches/request`, `POST /api/matches/[id]`, `GET /api/requests`. Pages: the **Request match** button on `/matches` and the `/requests` page.

## The flow

1. Student A presses **Request match** on an anonymous card. The browser names only two trips. The server loads both from the database and runs the engine again; if the engine would not show that pair (wrong gender, paused trip, full ride, no fare overlap, ...) the answer is a plain 404.
2. A `Match` row is created: `REQUEST_SENT`, source `STUDENT_REQUESTED`, A's side already accepted. Student B gets one email that does **not** name A.
3. B sees an anonymous card under **Waiting for your reply** and can **Accept** or **Decline**. A sees it under **Waiting for them** and can **Withdraw**.
4. **B accepts: the carpool is confirmed.** One side asks, the other accepts, and that is the confirmation (owner decision). In the same transaction the status becomes `CONFIRMED` and **one of the provider's seats is taken**. Both students now see each other's profile and both get one email.
5. Either student can **Cancel** an open or confirmed match. Cancelling a confirmed carpool gives the seat back, never above the trip's total.

It works the same whichever side asked: a provider can ask a seeker, or a seeker a provider. An admin-created request (Part 12) starts with neither side accepted; the second acceptance confirms it.

If both students press Request at the same time, the second press counts as accepting, so the pair ends `CONFIRMED`. A double click makes one request, not two (the database has a unique pair constraint and the code retries on a collision).

### When the ride is full

Seats are taken only at confirmation. If the provider has no seat left at the moment of the second accept, **the accept is refused** (`FULL`, 409) and nothing changes: the request stays open, no profile is revealed, and the student can decline or withdraw. When two requests for the last seat are accepted at the same moment, exactly one is confirmed (a conditional update decides it inside the database).

## Status rules (`status.ts`)

| Status              | Meaning                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `REQUEST_SENT`      | A student started it; the requester has accepted, the other has not                                                    |
| `PENDING`           | Created by the admin (Part 12): neither side has accepted yet                                                          |
| `SYSTEM_SUGGESTED`  | Reserved for system suggestions that become rows                                                                       |
| `CONFIRMED`         | Both accepted. Profiles are visible and a seat is taken                                                                |
| `MUTUALLY_ACCEPTED` | Legacy only: both accepted but no seat taken (an earlier version). Either student can finish it with "Confirm carpool" |
| `DECLINED`          | The recipient said no. Final: hidden from both feeds, cannot be requested again                                        |
| `CANCELLED`         | Withdrawn or ended. Final                                                                                              |

Only the recipient declines; only the requester withdraws. A student who is not part of a match gets the same 404 whether the match exists or not. The database independently refuses `MUTUALLY_ACCEPTED` or `CONFIRMED` without both acceptance times.

## What is revealed

Before both accept: the anonymous card from Part 9 and nothing else. After: name, university email (with a "contact via university email" link), department, batch, degree level, trip type, direction, the **exact** times, the general areas, vehicle and seats.
**Never shown, even after reveal:** fares, map pins, custom place names. The exact pickup point and the fare are agreed by email (plan sections 41 and 42).

## Emails (Gmail allows about 500 a day)

Only match events: request received, **confirmed** (to both), and cancelled (only when a confirmed match ends). Nothing for decline or withdrawal. The wording never names the other student. A failed or unconfigured mailer is logged and never breaks the action (unlike the verification mailer, which must succeed).

## Tests

`status.test.ts`: every rule plus a grid over every status, action and actor (privacy gate, closed matches never reopen, the second accept always confirms, strangers always refused). `tests/integration/requests.test.ts`: the whole flow against a real Prisma client, the double click, simultaneous requests, either side asking, server-side re-checks, seats (taken once, returned, never beyond the total, a full ride refusing the accept, two accepts for the last seat), the legacy half-finished row, privacy scans before and after reveal, and email events. Breaking the privacy gate, the seat check or the confirm-on-second-accept makes tests fail (checked).

## No double booking (seekers)

A seeker cannot have two confirmed carpools for the same ride. The rule works per **slot**: one direction on one weekday (or on the event date for a one-time trip), taken from what the engine says each carpool actually covers.

- If the seeker already has a confirmed carpool covering any of the same slots, **requesting** another is refused (`SEEKER_BOOKED`, 409) and so is **confirming** one that was requested earlier: "You already have a confirmed carpool for some of those days. Withdraw it first if you want to take this one." A provider who tries to ask, or accept, a booked seeker gets the same refusal worded for them, and the request simply stays open (they can decline it). An administrator cannot send such a pairing either.
- Different days or different directions are fine (Monday to Wednesday with one provider, Thursday and Friday with another; mornings with one, evenings with another).
- To switch, the seeker **withdraws** the confirmed carpool (Requests, Cancel match). The seat goes back to that provider, who gets an email naming the student who withdrew; then the new one can be confirmed. A confirmed carpool for an event that has already passed no longer blocks anything.
- Two providers accepting the same seeker at the same instant: a database lock per seeker lets exactly one win.
- Providers are never limited: a ride with several seats can carry several passengers.

Tests: `tests/integration/double-booking.test.ts` (11); disabling the check makes six of them fail.
