# Testing the matching with test accounts

You can't register a made-up student on the real site: registration needs a working NUST email to receive the code. So the repository ships a small file that adds **15 fake, already-verified students** straight into the database, each set up to show one thing the matching does. You log in as them, look at Matches and Requests, and compare with the table below.

Everything the table says is checked by an automated test (`tests/integration/test-accounts.test.ts`) that loads the same file and asks the real matching engine, so this page can't drift from the code. If you change the matching weights the percentages will move a little; the order, the "Strong / Fair" labels and the reasons will normally stay the same.

## Read this first

- **Apply the database migration first.** The new code reads one extra column (`Student.motionOn`). If the migration `20261121120000_student_motion_preference` has not been applied to the database the site is using, every page that reads a student fails. It only adds an empty column, so the old site keeps working after it.
- **The test students are real rows.** While they exist, real students whose trips match them will see them in their Matches. If real students already use the database, create a separate Neon branch for testing (below) or remove the test accounts the same day.
- **No email reaches anyone.** The addresses end in `@carpool-test.seecs.edu.pk`, a domain that does not exist. The site emails people about requests and confirmations; for these accounts the mail has nowhere to go (Gmail may send a "delivery failed" notice back to the mailbox the site sends from). With SMTP not configured, nothing is sent at all.
- **No admin account is included.** A known password on an administrator would be a hole. To try the admin pages use your own administrator account.

## Putting the accounts in

1. Open the Neon console, pick the project and the branch you are testing against, and open **SQL Editor**.
2. Paste the whole of `docs/test-accounts/seed.sql` and run it. It is safe to run again (rows that exist are left alone). If it stops with "Departments or places are missing", run the normal seed first (`npm run db:seed`, or the **DB · Deploy** workflow).
3. Log in at the site with any address in the table and this password: **`Test-Carpool-2026!`**

To remove them: paste `docs/test-accounts/cleanup.sql` and run it. It deletes every student whose address ends in `@carpool-test.seecs.edu.pk`, with their trips, requests and carpools. Nothing else is touched.

### A separate Neon branch (recommended when real students exist)

**Already done (2026-12-15):** the branch `testing-matching` in the `carpool` project holds these 15 accounts. Point a preview at it as described in `docs/DEPLOY.md`.

1. In Neon, **Branches → Create branch** from your main branch (call it `testing`). It starts as a copy of your data.
2. On that branch, run the migration file `prisma/migrations/20261121120000_student_motion_preference/migration.sql` in the SQL Editor, then `seed.sql`.
3. In Vercel, **Settings → Environment Variables**: add `DATABASE_URL` and `DIRECT_URL` for the **Preview** environment only, using the new branch's connection strings. Redeploy the `redesign` branch. The preview now uses the copy; production is untouched.
4. When finished, delete the Neon branch.

## Who is who

All addresses are `<name>@carpool-test.seecs.edu.pk`; for example `driver1@carpool-test.seecs.edu.pk`. Percentages are what the engine produced when this was written.

| Log in as | Person             | What they have                                                                                    | What you should see on Matches                                                                                |
| --------- | ------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `driver1` | Aisha Driver       | Offers a ride from G-13/1, Mon to Fri, to NUST 8:00 and back 4:30, 3 seats, Rs 400 to 500         | Suggested: Iqra Either 100%, Bushra Rider 90%. Under "Other students who could work": Ghazal Rider 67% (Fair) |
| `driver2` | Gul Driver         | Same, from G-13/2, **only 1 seat**                                                                | Suggested: Iqra 95%, Bushra 94%. Other: Ghazal 67%                                                            |
| `driver3` | Zain Driver (male) | Same, from G-13/2, 2 seats                                                                        | Only Hamza Rider 94%. Women never see him and he never sees them: gender is a hard rule                       |
| `rider1`  | Bushra Rider       | Needs a ride from G-13/2, 8:10 and 4:20, Rs 350 to 450                                            | Suggested: Gul 94%, Aisha 90%, Iqra 80% (she only covers the morning, so it is a partial match)               |
| `rider2`  | Dua Rider          | From G-13/1, to NUST only, at 11:30                                                               | **Nothing.** Her time doesn't overlap anyone's                                                                |
| `rider3`  | Eman Rider         | From F-10/1, within 1 km                                                                          | **Nothing.** Too far from every driver                                                                        |
| `rider4`  | Fiza Rider         | From G-13/1, fare Rs 100 to 200                                                                   | **Nothing.** The fare ranges don't overlap (the drivers ask 400 to 500)                                       |
| `rider5`  | Hamza Rider (male) | From G-13/2, 8:10 and 4:20                                                                        | Only Zain Driver 94%                                                                                          |
| `rider6`  | Ghazal Rider       | From G-10 within 8 km, Mon and Wed only, prefers a motorbike                                      | Only under "Other students who could work": Gul 67%, Aisha 67%, Iqra 58% (all Fair)                           |
| `either1` | Iqra Either        | Chose **Either**. Offers G-13/2 to NUST 8:10 (2 seats); looks for a ride from G-13/1 back at 4:30 | As provider: Bushra 80%; other: Ghazal 58%. As seeker: Aisha 100%, Gul 95%. The dashboard has two tabs        |
| `event1`  | Kiran Event        | Offers a ride to the "Career Fair" 21 days from the day you load the file, arriving 9:00          | Laiba Event 100%                                                                                              |
| `event2`  | Laiba Event        | Needs a ride to the same fair, same day                                                           | Kiran Event 100%                                                                                              |
| `event3`  | Maha Event         | Same fair name, but a week later                                                                  | **Nothing.** A different day never matches                                                                    |
| `paused`  | Jaza Paused        | Availability switched **off**                                                                     | Nothing, and nobody sees her                                                                                  |
| `new`     | Noor New           | Has not chosen what to do and has no trips                                                        | The first-time setup screen: pick the animation, then Offer / Find / Either                                   |

## Things to try

Use a private window for the second person: logging in as someone else in the same window replaces the first person's session.

1. **A full carpool.** `rider1` > Matches > **Request match** on Aisha. In a private window log in as `driver1` > Requests > Incoming: Bushra is anonymous ("NUST student", department, batch). Press **Accept**. Both of you now find the other under **Confirmed** with name and university email. Either can press **Cancel match**.
2. **The one seat runs out.** `either1` (as a seeker) requests Gul, then `rider1` requests Gul. As `driver2` accept Bushra. Gul is now full: Iqra's request shows "This ride is full now, so it can't be accepted" (she can still withdraw it), `driver2` can't accept it, and Gul has left every other rider's list.
3. **Nobody is booked twice.** `rider1` requests both Aisha and Gul. `driver1` accepts, which confirms the carpool. When `driver2` then tries to accept, it is refused because Bushra already has a carpool on those days.
4. **Make a match appear.** Log in as `rider2` and edit the trip (My trips > Edit trip > Schedule), setting the morning time to 8:00. Open Matches > Refresh: Aisha and Gul appear. Do the same for `rider4` by changing the fare to 400 to 500, and for `rider3` by choosing a sector near G-13.
5. **Withdraw on both sides.** After a request is sent, both the person who sent it and the person who received it have **Withdraw request**; the receiver also has **Decline**. A declined or withdrawn pair can't be asked again, and the pair disappears from both lists.
6. **Switch from Either to Offering.** `either1` sends a request as a seeker, then Profile > What are you looking for? > **Offer a ride**. The page warns that the rider side will disappear, the trip is kept but hidden, and 1 waiting request will be withdrawn (a withdrawn request can't be sent again). After saving, the dashboard, My trips and Matches show only the provider side. Choosing **Either** again brings the hidden trip back.
7. **First-time setup.** Log in as `new`: choose animations on or off (it applies at once and is saved to the account, so a second browser shows the same), then choose what you do.
8. **Availability.** `paused` turns availability on (Dashboard or Profile) and appears in Aisha's and Gul's Matches; turn it off again and she goes.

## How the matching decides (short version)

A pair is shown only if all the hard rules pass: one offers and one needs, different students, both accounts and both trips active, **same gender**, the ride has a free seat, the fare ranges overlap, the trips are the same kind (regular or the same event on the same day), and they share a direction.

Then it scores out of 100: where they live 35, times 30, where in NUST 20, vehicle 10, fare 5. A score of 85 or more is "Strong", 70 or more "Good", 50 or more "Fair". Matches of 70 or more are "Suggested for you" (at most five); lower ones are listed under "Other students who could work". Location and time are flexible, but if the reach (radius) or the times can't meet at all the pair is dropped.

## Other tests

- `npm test` runs every automated test (matching rules, requests, privacy, trips, admin, the test accounts above) against an in-memory database. No setup is needed.
- `npm run e2e` drives a real browser against a fresh database seeded with these same accounts (see `e2e/README.md`). `e2e/multi-user.spec.ts` runs several students at once in separate browser sessions: score order, privacy before and after accepting, two riders racing for the last seat, two drivers accepting the same rider at once, decline and withdraw, 7-day expiry, past events, availability, Either, administrator pairing and the 401/403/404/422/429 answers.
