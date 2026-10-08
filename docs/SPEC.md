# NUST Carpool: Condensed Spec

Condensed from the owner's full plan. Where this file and the plan disagree, ask the owner.

## Definition

NUST-exclusive, ID-verified carpool **matching** platform (not ride-hailing). Flow:
verify student → collect travel needs → score compatible students → show **anonymous** cards → one side requests → **both accept** → full profiles revealed → talk by NUST email.

## Roles

Student (choice: **Offer**, **Find**, or **Either**; Either sees both provider and seeker sides on one account) and **Admin**.

## Registration

1. Upload/scan NUST ID → in-browser OCR → name, batch, department → student confirms/edits.
2. Gender (Male/Female), degree level (Bachelor's/Master's), NUST email.
3. Email verification code/link. Account active only after verification ("NUST Email Verified ✓").

- Sample email: `gsaleem.bsds24seecs@seecs.edu.pk` = initial+surname . degree+program, batch year, department. Other departments (NBS, S3H) use other patterns. Allowed domains are config.

## Trips

- Type: **Regular commute** (weekly) or **One-time/Event** (date, event name).
- Direction: Going to NUST / Leaving NUST / Both. Morning and evening are matched **independently**.
- Regular: per-day grid (Mon–Sun), each day has own going time, leaving time, flexibility. Days can be blank.
- Event: event/purpose, date, going/return time, direction, start, destination, vehicle, flexibility, fare.
- A student can have several trips (e.g. regular + event). Each trip and the account have an Active/Inactive status.

## Locations

- Pick via sector dropdown, map point, or custom text. Map-based, not name-matching. Distance computed from coordinates.
- Pickup radius options: 500 m, 1, 2, 3, 5, 10 km, "as much as possible". Also selectable regions (e.g. G-13/1, G-13/2, G-14). Radius, regions, or both.
- Drop-off options: NUST generally, specific gate, specific department, sector, map point, custom. Providers declare where they will drop; a seeker is a _direct_ destination match only if inside that.
- Exact addresses are never shown publicly.

## Flexibility (independent knobs, no single "search width")

Time: none, ±10, ±20, ±30, ±40, ±60, as much as possible. Separate for arrival and departure. Separate distance for pickup and drop-off.

## Vehicle and seats

Provider: Car or Motorbike + seats. Seeker: Car, Motorbike, or Either. Vehicle is a **soft** factor. Seats drop as matches confirm; at 0 the provider is "Full" and no longer recommended (account stays).

## Fare

Both sides give a **min–max range**, private. Ranges must overlap or the pair is not recommended. Never shown on cards. Either users have separate ranges for providing vs seeking.

## Matching engine

Hard filters (reject): both active; **same gender**; seat available; fare ranges overlap; same date for one-time trips; trip physically possible.
Gender is a prerequisite, **not part of the score**. Batch and degree level are **not** constraints (shown only for human judgment).

Score (starting weights, tunable in `src/config/app.ts`): location 35, time 30, destination 20, vehicle 10, fare 5.

- Per-student flexibility settings applied. Everything non-hard is flexible: G-13/1 vs G-13/2 at 8:00 vs 8:15 can be an excellent match; SEECS vs "NUST generally" can match if provider allows.
- Route practicality (provider pickup → seeker pickup → NUST detour) feeds the location score. Not a navigation app.
- Regular trips compared **day by day**: show overlapping days (e.g. Mon+Wed). Morning and evening scored separately, so "morning-only match" is valid.
- Event: same event + same date = strong bonus, but different event text alone does not reject.
- Each score has a short human explanation (✓ lines).

## Anonymous cards

Show: department, batch, degree, vehicle, seats, general pickup area, general destination, schedule, trip/event info, score, explanation, **Request Match**.
Never show before mutual acceptance: name, NUST email, phone, exact home/pickup point, fare values.
Two feeds: **System Suggested** and **Relevant anonymous profiles** (filtered and ranked, not everyone).

## Request workflow

Either student can request from a card. Requester stays anonymous until acceptance.
Statuses: `SYSTEM_SUGGESTED → REQUEST_SENT → PENDING → DECLINED | MUTUALLY_ACCEPTED → CONFIRMED → CANCELLED/INACTIVE`.
Source: `SYSTEM_SUGGESTED | STUDENT_REQUESTED | ADMIN_CREATED`.
After both accept: full profile (name, dept, batch, degree, vehicle, full schedule, from/to) and a "Contact via University Email" action. Phone sharing is voluntary and off-platform. Exact pickup point, timing and fare are negotiated over email.
Privacy principle: **the more committed, the more revealed.**

## Admin

Separate dashboard: all/active/inactive profiles, search (name, department, batch, degree, sector, vehicle, offer/find/either, active, trip type), view profile, **deactivate/remove** (soft: removed from matching, records kept), system-suggested pairs table (provider, seeker, score, status), **manual pairing** with computed score, **send match request to both sides**. Admin never force-matches.

## Pages

Public: Home, Login, Registration, Verification.
Student: Dashboard, My Profile, My Trips, Create/Edit Trip, Suggested Matches, Relevant Matches, Requests, Confirmed Matches, Availability.
Admin: Dashboard, All Profiles, Search, Profile Management, Suggested Matches, Manual Matching, Match Requests, Confirmed Matches, Inactive/Removed.

## Data entities

Student, Trip, Schedule (per day), Location, Vehicle, Fare, Match (provider, seeker, score, source, status, timestamps).

## Out of scope

In-app chat, live GPS, ride-hailing, payments, navigation, advanced route optimisation, ratings/reviews, public profiles, AI/ML matching, phone-number-first contact.

## Worked examples (use as end-to-end tests in Part 14)

1. Female provider, G-13/1, Car, 2 seats, radius 2 km, areas G-13/1 + G-13/2, Mon–Fri 8:00/16:00 ±20, Rs 400–500 ↔ female seeker G-13/2, 8:15/16:10, Car, Rs 350–450 → ~91%, fare overlap 400–450, request → accept → reveal.
2. NUST Concert, 15 Oct, return 8:00 PM, to G-13/1, ±20 ↔ same event/date, 8:15 PM, G-13/1, ±20 → strong match.
