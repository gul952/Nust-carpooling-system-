# Student dashboards (Part 11)

Code: `src/lib/dashboard/summary.ts` (pure `summarize` plus `getDashboardSummary` for the database), `src/components/DashboardSide.tsx`, `src/components/RefreshButton.tsx`, `src/components/Tabs.tsx`, `src/app/(app)/dashboard/page.tsx`.

## What a student sees

One dashboard for everyone. It shows only the **sides** the student's choice allows:

| Student chose | Sections shown                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| Offer a ride  | **My ride offers**                                                                                          |
| Find a ride   | **My ride requirements**                                                                                    |
| Either        | Two tabs, **As a ride provider** and **As a ride seeker**; a tab shows how many requests wait for an answer |

Trips on a side the choice no longer allows are **kept, not deleted**, but they are hidden everywhere (dashboard, My trips, Matches) and match nobody. A short notice on the dashboard and on My trips says how many are hidden; choosing Either again brings them back. Switching also withdraws the requests still waiting on the closed side: see "Switching sides" in `docs/REQUESTS.md`.

**At the top:** one status strip with the availability switch, "You are Offering rides · Change" (a link that opens that section of the profile) and, for admins, the Admin link. Under it, notices: availability off, "N requests waiting for your reply" with a link, trips hidden by the choice. Beside the title, "Updated 10:39 PM" and a **Refresh** button that reloads the figures without leaving the page. The page also refreshes by itself when the student comes back to the tab after more than 30 seconds away.

**Each side** has: four counters (Active trips, Suggested matches, Waiting for your reply, Confirmed carpools), a line for requests the student sent that are still unanswered, **My ride / My requirements** (the trips with status, Full and Finish setup), **Accepted by both** (a legacy state, see `docs/REQUESTS.md`), **Confirmed carpools** (name and university email, shown only after both accepted; the first three, then "View all"), and **Suggested for you** (the best three matches with a Request match button, and a link to all matches). My Profile, My Trips, Matches, Requests and Availability keep their own pages.

## Rules (`summary.ts`)

- Suggestions are the best matches across the side's **active** trips, one entry per other student's trip (its best score), best first, at most three. A student with a request already in progress is not suggested again (they are in Requests).
- A student whose availability is off sees no suggestions (they are hidden from matching too).
- "Waiting for your reply" counts the open requests the student has **not** accepted (`MatchItem.awaitingYou`), including one that can no longer be accepted because the ride filled up, since the student can still decline it. "Sent, still waiting" counts the open requests the student has accepted.
- The page is computed when it is opened. Nothing about a student is stored or cached: the free tier has no background jobs, and a student has at most 10 trips, so the cost stays small. The trips, matches and suggestions are read side by side, and the neighbourhood list used to name areas is kept for a few minutes (see `docs/MATCHING.md`, section 12).
- Everything comes from the signed-in student's own trips and matches; nothing else is read.

## Tests

`summary.test.ts`: which sides show for each choice, sides kept apart for Either, hidden trips counted, deduplication and ordering, the three-card cap, requests in progress left out, requests that can no longer be accepted, drafts and full rides, event titles. Live over HTTP with three accounts: the Either dashboard shows both sides, a student with no matches sees "No matches yet", a request raises the banner for the recipient, names and emails appear only after both accepted, availability off shows the notice, signed-out redirects to login, and no private data appeared before the reveal. In a browser (`e2e/`): the Either dashboard has one tab per side with the number to answer on it, and Refresh shows a new request without leaving the page.
