-- Database-level integrity rules that Prisma's schema language cannot express.
-- These make invalid states impossible regardless of application bugs.

-- Student -------------------------------------------------------------------
ALTER TABLE "Student"
  ADD CONSTRAINT "Student_email_lowercase_chk" CHECK ("email" = lower("email")),
  ADD CONSTRAINT "Student_batch_range_chk" CHECK ("batch" BETWEEN 2000 AND 2100),
  ADD CONSTRAINT "Student_removed_at_chk" CHECK ("accountStatus" <> 'REMOVED' OR "removedAt" IS NOT NULL);

ALTER TABLE "EmailVerification"
  ADD CONSTRAINT "EmailVerification_attempts_chk" CHECK ("attempts" >= 0);

-- Trip ----------------------------------------------------------------------
ALTER TABLE "Trip"
  ADD CONSTRAINT "Trip_fare_range_chk" CHECK ("fareMin" >= 0 AND "fareMax" >= "fareMin"),
  ADD CONSTRAINT "Trip_total_seats_chk" CHECK ("totalSeats" IS NULL OR "totalSeats" BETWEEN 1 AND 8),
  ADD CONSTRAINT "Trip_seats_available_chk" CHECK (
    "seatsAvailable" IS NULL OR ("seatsAvailable" >= 0 AND "seatsAvailable" <= "totalSeats")
  ),
  -- A motorbike carries at most one passenger.
  ADD CONSTRAINT "Trip_motorbike_seats_chk" CHECK ("vehicleType" IS DISTINCT FROM 'MOTORBIKE' OR "totalSeats" = 1),
  -- OFFER trips describe a vehicle and seats; FIND trips describe a vehicle preference.
  ADD CONSTRAINT "Trip_role_fields_chk" CHECK (
    ("role" = 'OFFER' AND "vehicleType" IS NOT NULL AND "totalSeats" IS NOT NULL
       AND "seatsAvailable" IS NOT NULL AND "vehiclePreference" IS NULL)
    OR
    ("role" = 'FIND' AND "vehiclePreference" IS NOT NULL AND "vehicleType" IS NULL
       AND "totalSeats" IS NULL AND "seatsAvailable" IS NULL)
  ),
  -- ONE_TIME trips need a date; REGULAR trips must not carry event fields.
  ADD CONSTRAINT "Trip_type_fields_chk" CHECK (
    ("tripType" = 'ONE_TIME' AND "eventDate" IS NOT NULL)
    OR
    ("tripType" = 'REGULAR' AND "eventDate" IS NULL AND "eventName" IS NULL)
  );

-- ScheduleSlot --------------------------------------------------------------
ALTER TABLE "ScheduleSlot"
  ADD CONSTRAINT "ScheduleSlot_going_range_chk" CHECK ("goingMinutes" IS NULL OR "goingMinutes" BETWEEN 0 AND 1439),
  ADD CONSTRAINT "ScheduleSlot_leaving_range_chk" CHECK ("leavingMinutes" IS NULL OR "leavingMinutes" BETWEEN 0 AND 1439),
  ADD CONSTRAINT "ScheduleSlot_going_flex_chk" CHECK ("goingFlexMinutes" IS NULL OR "goingFlexMinutes" >= 0),
  ADD CONSTRAINT "ScheduleSlot_leaving_flex_chk" CHECK ("leavingFlexMinutes" IS NULL OR "leavingFlexMinutes" >= 0),
  ADD CONSTRAINT "ScheduleSlot_has_time_chk" CHECK ("goingMinutes" IS NOT NULL OR "leavingMinutes" IS NOT NULL);

-- TripLocation --------------------------------------------------------------
ALTER TABLE "TripLocation"
  ADD CONSTRAINT "TripLocation_radius_chk" CHECK ("radiusM" IS NULL OR "radiusM" >= 0),
  ADD CONSTRAINT "TripLocation_lat_chk" CHECK ("lat" IS NULL OR "lat" BETWEEN -90 AND 90),
  ADD CONSTRAINT "TripLocation_lng_chk" CHECK ("lng" IS NULL OR "lng" BETWEEN -180 AND 180),
  ADD CONSTRAINT "TripLocation_kind_fields_chk" CHECK (
    ("kind" = 'NUST_GENERAL' AND "placeId" IS NULL)
    OR ("kind" IN ('NUST_GATE', 'NUST_DEPARTMENT', 'SECTOR') AND "placeId" IS NOT NULL)
    OR ("kind" = 'MAP_POINT' AND "lat" IS NOT NULL AND "lng" IS NOT NULL)
    OR ("kind" = 'CUSTOM' AND "label" IS NOT NULL)
  );

-- Match ---------------------------------------------------------------------
ALTER TABLE "Match"
  ADD CONSTRAINT "Match_score_range_chk" CHECK ("score" BETWEEN 0 AND 100),
  ADD CONSTRAINT "Match_distinct_students_chk" CHECK ("providerStudentId" <> "seekerStudentId"),
  ADD CONSTRAINT "Match_distinct_trips_chk" CHECK ("providerTripId" <> "seekerTripId"),
  -- Privacy gate: full profiles are only revealed after BOTH sides accepted.
  ADD CONSTRAINT "Match_acceptance_gate_chk" CHECK (
    "status" NOT IN ('MUTUALLY_ACCEPTED', 'CONFIRMED')
    OR ("providerAcceptedAt" IS NOT NULL AND "seekerAcceptedAt" IS NOT NULL)
  );
