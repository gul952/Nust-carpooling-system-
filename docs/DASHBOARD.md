# Student dashboards (Part 11)

Code: `src/lib/dashboard/summary.ts` (pure `summarize` plus `getDashboardSummary` for the database), `src/components/DashboardSide.tsx`, `src/app/(app)/dashboard/page.tsx`.

## What a student sees

One dashboard for everyone. It shows a **side** for each role the student can play:

| Student chose | Sections shown                                                    |
| ------------- | ----------------------------------------------------------------- |
| Offer a ride  | **My ride offers**                                                |
| Find a ride   | **My ride requirements**                                          |
| Either        | **As a ride provider** and **As a ride seeker**, on the same page |

A side that already has trips stays visible even if the student later changes their choice, so existing trips never disappear.

Each side has: four counters (active trips, suggested matches, waiting for your reply, confirmed carpools), a line for requests the student sent that are still unanswered, **My ride / My requirements** (the trips with status, Full and Finish setup), **Both accepted** and **Confirmed carpools** (name and university email, shown only after both accepted), and **Suggested for you** (the best three matches with a Request match button, and a link to all matches). Plan pages not repeated here: My Profile, My Trips, Relevant Matches (`/matches`), Requests and Availability keep their own pages.

Above the sides: the availability switch, a notice when availability is off, and a banner when requests are waiting for a reply.

## Rules (`summary.ts`)

- Suggestions are the best matches across the side's **active** trips, one entry per other student's trip (its best score), best first, at most three. A student with a request already in progress is not suggested again (they are in Requests).
- A student whose availability is off sees no suggestions (they are hidden from matching too).
- The page is computed when it is opened. Nothing is stored or cached: the free tier has no background jobs, and a student has at most 10 trips, so the cost stays small.
- Everything comes from the signed-in student's own trips and matches; nothing else is read.

## Tests

`summary.test.ts` (8): which sides show for each choice, sides kept apart for Either, deduplication and ordering, the three-card cap, requests in progress left out, drafts and full rides, event titles. Live over HTTP with three accounts: the Either dashboard shows both sides, a student with no matches sees "No matches yet", a request raises the banner for the recipient, names and emails appear only after both accepted, availability off shows the notice, signed-out redirects to login, and no private data appeared before the reveal.
