-- NUST Carpool: test accounts for checking the matching logic.
--
-- What this does: adds 15 fake, already-verified students (all ending in @carpool-test.seecs.edu.pk) with
-- trips, so you can log in as them and see the real matching engine at work. See docs/TESTING.md for who
-- is who and what you should see. Every account uses the password written there.
--
-- It is safe to run more than once (rows that already exist are left alone). Run
-- docs/test-accounts/cleanup.sql to delete everything this file adds. Nothing else is touched.
--
-- Before you run it: the normal database seed (departments and places) must already have been run.
-- The two event trips use dates counted from the day you run this (21 and 28 days ahead).
--
-- The address domain does not exist, so no email can reach a real mailbox.

BEGIN;

DO $check$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "Place" WHERE "code" = 'SECTOR_G-13/1')
     OR NOT EXISTS (SELECT 1 FROM "Department" WHERE "code" = 'SEECS') THEN
    RAISE EXCEPTION 'Departments or places are missing. Run the normal database seed first (npm run db:seed, or the "DB · Deploy" workflow).';
  END IF;
END
$check$;

-- Students (password hash is the same for all of them)
INSERT INTO "Student" ("id","email","name","departmentCode","batch","degreeLevel","gender","role","accountStatus","mode","emailVerifiedAt","passwordHash","createdAt","updatedAt") VALUES
  ('tst_driver1', 'driver1@carpool-test.seecs.edu.pk', 'Aisha Driver', 'SEECS', 2022, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'OFFER', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_driver2', 'driver2@carpool-test.seecs.edu.pk', 'Gul Driver', 'NBS', 2021, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'OFFER', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_driver3', 'driver3@carpool-test.seecs.edu.pk', 'Zain Driver', 'SEECS', 2022, 'BACHELORS', 'MALE', 'STUDENT', 'ACTIVE', 'OFFER', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_either1', 'either1@carpool-test.seecs.edu.pk', 'Iqra Either', 'SADA', 2024, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'EITHER', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_event1', 'event1@carpool-test.seecs.edu.pk', 'Kiran Event', 'SEECS', 2022, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'OFFER', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_event2', 'event2@carpool-test.seecs.edu.pk', 'Laiba Event', 'NBS', 2023, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'FIND', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_event3', 'event3@carpool-test.seecs.edu.pk', 'Maha Event', 'SMME', 2023, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'FIND', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_new', 'new@carpool-test.seecs.edu.pk', 'Noor New', 'NBS', 2024, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', NULL, now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_paused', 'paused@carpool-test.seecs.edu.pk', 'Jaza Paused', 'SEECS', 2023, 'BACHELORS', 'FEMALE', 'STUDENT', 'INACTIVE', 'FIND', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_rider1', 'rider1@carpool-test.seecs.edu.pk', 'Bushra Rider', 'SMME', 2023, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'FIND', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_rider2', 'rider2@carpool-test.seecs.edu.pk', 'Dua Rider', 'SCEE', 2023, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'FIND', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_rider3', 'rider3@carpool-test.seecs.edu.pk', 'Eman Rider', 'S3H', 2024, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'FIND', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_rider4', 'rider4@carpool-test.seecs.edu.pk', 'Fiza Rider', 'ASAB', 2022, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'FIND', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_rider5', 'rider5@carpool-test.seecs.edu.pk', 'Hamza Rider', 'SEECS', 2023, 'BACHELORS', 'MALE', 'STUDENT', 'ACTIVE', 'FIND', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now()),
  ('tst_rider6', 'rider6@carpool-test.seecs.edu.pk', 'Ghazal Rider', 'S3H', 2023, 'BACHELORS', 'FEMALE', 'STUDENT', 'ACTIVE', 'FIND', now(), 'scrypt$16384$8$1$bhMvpTPAMHz2M4i2dP67FA==$BUoP/6cdCMYEmC7vcp7QQX+zQF7HjE65/x3l/a3oqpA=', now(), now())
ON CONFLICT DO NOTHING;

-- Trips
INSERT INTO "Trip" ("id","studentId","role","tripType","direction","status","eventName","eventDate","vehicleType","totalSeats","seatsAvailable","vehiclePreference","fareMin","fareMax","createdAt","updatedAt") VALUES
  ('tst_driver1_offer', 'tst_driver1', 'OFFER', 'REGULAR', 'BOTH', 'ACTIVE', NULL, NULL, 'CAR', 3, 3, NULL, 400, 500, now(), now()),
  ('tst_driver2_offer', 'tst_driver2', 'OFFER', 'REGULAR', 'BOTH', 'ACTIVE', NULL, NULL, 'CAR', 1, 1, NULL, 400, 500, now(), now()),
  ('tst_rider1_find', 'tst_rider1', 'FIND', 'REGULAR', 'BOTH', 'ACTIVE', NULL, NULL, NULL, NULL, NULL, 'CAR', 350, 450, now(), now()),
  ('tst_rider2_find', 'tst_rider2', 'FIND', 'REGULAR', 'TO_NUST', 'ACTIVE', NULL, NULL, NULL, NULL, NULL, 'CAR', 350, 450, now(), now()),
  ('tst_rider3_find', 'tst_rider3', 'FIND', 'REGULAR', 'BOTH', 'ACTIVE', NULL, NULL, NULL, NULL, NULL, 'CAR', 350, 450, now(), now()),
  ('tst_rider4_find', 'tst_rider4', 'FIND', 'REGULAR', 'BOTH', 'ACTIVE', NULL, NULL, NULL, NULL, NULL, 'CAR', 100, 200, now(), now()),
  ('tst_rider5_find', 'tst_rider5', 'FIND', 'REGULAR', 'BOTH', 'ACTIVE', NULL, NULL, NULL, NULL, NULL, 'CAR', 350, 450, now(), now()),
  ('tst_rider6_find', 'tst_rider6', 'FIND', 'REGULAR', 'BOTH', 'ACTIVE', NULL, NULL, NULL, NULL, NULL, 'MOTORBIKE', 350, 450, now(), now()),
  ('tst_driver3_offer', 'tst_driver3', 'OFFER', 'REGULAR', 'BOTH', 'ACTIVE', NULL, NULL, 'CAR', 2, 2, NULL, 400, 500, now(), now()),
  ('tst_either1_offer', 'tst_either1', 'OFFER', 'REGULAR', 'TO_NUST', 'ACTIVE', NULL, NULL, 'CAR', 2, 2, NULL, 350, 450, now(), now()),
  ('tst_either1_find', 'tst_either1', 'FIND', 'REGULAR', 'FROM_NUST', 'ACTIVE', NULL, NULL, NULL, NULL, NULL, 'CAR', 400, 500, now(), now()),
  ('tst_event1_offer', 'tst_event1', 'OFFER', 'ONE_TIME', 'TO_NUST', 'ACTIVE', 'Career Fair', (CURRENT_DATE + 21), 'CAR', 2, 2, NULL, 300, 400, now(), now()),
  ('tst_event2_find', 'tst_event2', 'FIND', 'ONE_TIME', 'TO_NUST', 'ACTIVE', 'Career Fair', (CURRENT_DATE + 21), NULL, NULL, NULL, 'CAR', 300, 400, now(), now()),
  ('tst_event3_find', 'tst_event3', 'FIND', 'ONE_TIME', 'TO_NUST', 'ACTIVE', 'Career Fair', (CURRENT_DATE + 28), NULL, NULL, NULL, 'CAR', 300, 400, now(), now()),
  ('tst_paused_find', 'tst_paused', 'FIND', 'REGULAR', 'BOTH', 'ACTIVE', NULL, NULL, NULL, NULL, NULL, 'CAR', 350, 450, now(), now())
ON CONFLICT DO NOTHING;

-- Schedules (days and times; minutes are counted from midnight)
INSERT INTO "ScheduleSlot" ("id","tripId","day","goingMinutes","leavingMinutes","goingFlexMinutes","leavingFlexMinutes") VALUES
  ('tst_driver1_offer_MON', 'tst_driver1_offer', 'MON', 480, 990, 20, 20),
  ('tst_driver1_offer_TUE', 'tst_driver1_offer', 'TUE', 480, 990, 20, 20),
  ('tst_driver1_offer_WED', 'tst_driver1_offer', 'WED', 480, 990, 20, 20),
  ('tst_driver1_offer_THU', 'tst_driver1_offer', 'THU', 480, 990, 20, 20),
  ('tst_driver1_offer_FRI', 'tst_driver1_offer', 'FRI', 480, 990, 20, 20),
  ('tst_driver2_offer_MON', 'tst_driver2_offer', 'MON', 480, 990, 20, 20),
  ('tst_driver2_offer_TUE', 'tst_driver2_offer', 'TUE', 480, 990, 20, 20),
  ('tst_driver2_offer_WED', 'tst_driver2_offer', 'WED', 480, 990, 20, 20),
  ('tst_driver2_offer_THU', 'tst_driver2_offer', 'THU', 480, 990, 20, 20),
  ('tst_driver2_offer_FRI', 'tst_driver2_offer', 'FRI', 480, 990, 20, 20),
  ('tst_rider1_find_MON', 'tst_rider1_find', 'MON', 490, 980, 20, 20),
  ('tst_rider1_find_TUE', 'tst_rider1_find', 'TUE', 490, 980, 20, 20),
  ('tst_rider1_find_WED', 'tst_rider1_find', 'WED', 490, 980, 20, 20),
  ('tst_rider1_find_THU', 'tst_rider1_find', 'THU', 490, 980, 20, 20),
  ('tst_rider1_find_FRI', 'tst_rider1_find', 'FRI', 490, 980, 20, 20),
  ('tst_rider2_find_MON', 'tst_rider2_find', 'MON', 690, NULL, 10, NULL),
  ('tst_rider2_find_TUE', 'tst_rider2_find', 'TUE', 690, NULL, 10, NULL),
  ('tst_rider2_find_WED', 'tst_rider2_find', 'WED', 690, NULL, 10, NULL),
  ('tst_rider2_find_THU', 'tst_rider2_find', 'THU', 690, NULL, 10, NULL),
  ('tst_rider2_find_FRI', 'tst_rider2_find', 'FRI', 690, NULL, 10, NULL),
  ('tst_rider3_find_MON', 'tst_rider3_find', 'MON', 480, 990, 20, 20),
  ('tst_rider3_find_TUE', 'tst_rider3_find', 'TUE', 480, 990, 20, 20),
  ('tst_rider3_find_WED', 'tst_rider3_find', 'WED', 480, 990, 20, 20),
  ('tst_rider3_find_THU', 'tst_rider3_find', 'THU', 480, 990, 20, 20),
  ('tst_rider3_find_FRI', 'tst_rider3_find', 'FRI', 480, 990, 20, 20),
  ('tst_rider4_find_MON', 'tst_rider4_find', 'MON', 480, 990, 20, 20),
  ('tst_rider4_find_TUE', 'tst_rider4_find', 'TUE', 480, 990, 20, 20),
  ('tst_rider4_find_WED', 'tst_rider4_find', 'WED', 480, 990, 20, 20),
  ('tst_rider4_find_THU', 'tst_rider4_find', 'THU', 480, 990, 20, 20),
  ('tst_rider4_find_FRI', 'tst_rider4_find', 'FRI', 480, 990, 20, 20),
  ('tst_rider5_find_MON', 'tst_rider5_find', 'MON', 490, 980, 20, 20),
  ('tst_rider5_find_TUE', 'tst_rider5_find', 'TUE', 490, 980, 20, 20),
  ('tst_rider5_find_WED', 'tst_rider5_find', 'WED', 490, 980, 20, 20),
  ('tst_rider5_find_THU', 'tst_rider5_find', 'THU', 490, 980, 20, 20),
  ('tst_rider5_find_FRI', 'tst_rider5_find', 'FRI', 490, 980, 20, 20),
  ('tst_rider6_find_MON', 'tst_rider6_find', 'MON', 500, 1010, 20, 20),
  ('tst_rider6_find_WED', 'tst_rider6_find', 'WED', 500, 1010, 20, 20),
  ('tst_driver3_offer_MON', 'tst_driver3_offer', 'MON', 480, 990, 20, 20),
  ('tst_driver3_offer_TUE', 'tst_driver3_offer', 'TUE', 480, 990, 20, 20),
  ('tst_driver3_offer_WED', 'tst_driver3_offer', 'WED', 480, 990, 20, 20),
  ('tst_driver3_offer_THU', 'tst_driver3_offer', 'THU', 480, 990, 20, 20),
  ('tst_driver3_offer_FRI', 'tst_driver3_offer', 'FRI', 480, 990, 20, 20),
  ('tst_either1_offer_MON', 'tst_either1_offer', 'MON', 490, NULL, 20, NULL),
  ('tst_either1_offer_TUE', 'tst_either1_offer', 'TUE', 490, NULL, 20, NULL),
  ('tst_either1_offer_WED', 'tst_either1_offer', 'WED', 490, NULL, 20, NULL),
  ('tst_either1_offer_THU', 'tst_either1_offer', 'THU', 490, NULL, 20, NULL),
  ('tst_either1_offer_FRI', 'tst_either1_offer', 'FRI', 490, NULL, 20, NULL),
  ('tst_either1_find_MON', 'tst_either1_find', 'MON', NULL, 990, NULL, 20),
  ('tst_either1_find_TUE', 'tst_either1_find', 'TUE', NULL, 990, NULL, 20),
  ('tst_either1_find_WED', 'tst_either1_find', 'WED', NULL, 990, NULL, 20),
  ('tst_either1_find_THU', 'tst_either1_find', 'THU', NULL, 990, NULL, 20),
  ('tst_either1_find_FRI', 'tst_either1_find', 'FRI', NULL, 990, NULL, 20),
  ('tst_event1_offer_event', 'tst_event1_offer', NULL, 540, NULL, 30, NULL),
  ('tst_event2_find_event', 'tst_event2_find', NULL, 540, NULL, 30, NULL),
  ('tst_event3_find_event', 'tst_event3_find', NULL, 540, NULL, 30, NULL),
  ('tst_paused_find_MON', 'tst_paused_find', 'MON', 490, 980, 20, 20),
  ('tst_paused_find_TUE', 'tst_paused_find', 'TUE', 490, 980, 20, 20),
  ('tst_paused_find_WED', 'tst_paused_find', 'WED', 490, 980, 20, 20),
  ('tst_paused_find_THU', 'tst_paused_find', 'THU', 490, 980, 20, 20),
  ('tst_paused_find_FRI', 'tst_paused_find', 'FRI', 490, 980, 20, 20)
ON CONFLICT DO NOTHING;

-- Places (sectors and NUST spots are looked up by their code)
INSERT INTO "TripLocation" ("id","tripId","role","kind","placeId","lat","lng","label","radiusM","isPrimary") VALUES
  ('tst_driver1_offer_pickup_0', 'tst_driver1_offer', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/1'), NULL, NULL, NULL, 2000, true),
  ('tst_driver1_offer_dropoff_1', 'tst_driver1_offer', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_driver2_offer_pickup_0', 'tst_driver2_offer', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/2'), NULL, NULL, NULL, 2000, true),
  ('tst_driver2_offer_dropoff_1', 'tst_driver2_offer', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_rider1_find_pickup_0', 'tst_rider1_find', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/2'), NULL, NULL, NULL, 2000, true),
  ('tst_rider1_find_dropoff_1', 'tst_rider1_find', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_rider2_find_pickup_0', 'tst_rider2_find', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/1'), NULL, NULL, NULL, 2000, true),
  ('tst_rider2_find_dropoff_1', 'tst_rider2_find', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_rider3_find_pickup_0', 'tst_rider3_find', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_F-10/1'), NULL, NULL, NULL, 1000, true),
  ('tst_rider3_find_dropoff_1', 'tst_rider3_find', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_rider4_find_pickup_0', 'tst_rider4_find', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/1'), NULL, NULL, NULL, 2000, true),
  ('tst_rider4_find_dropoff_1', 'tst_rider4_find', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_rider5_find_pickup_0', 'tst_rider5_find', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/2'), NULL, NULL, NULL, 2000, true),
  ('tst_rider5_find_dropoff_1', 'tst_rider5_find', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_rider6_find_pickup_0', 'tst_rider6_find', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-10'), NULL, NULL, NULL, 8000, true),
  ('tst_rider6_find_dropoff_1', 'tst_rider6_find', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_driver3_offer_pickup_0', 'tst_driver3_offer', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/2'), NULL, NULL, NULL, 2000, true),
  ('tst_driver3_offer_dropoff_1', 'tst_driver3_offer', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_either1_offer_pickup_0', 'tst_either1_offer', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/2'), NULL, NULL, NULL, 2000, true),
  ('tst_either1_offer_dropoff_1', 'tst_either1_offer', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_either1_find_pickup_0', 'tst_either1_find', 'PICKUP', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_either1_find_dropoff_1', 'tst_either1_find', 'DROPOFF', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/1'), NULL, NULL, NULL, 2000, true),
  ('tst_event1_offer_pickup_0', 'tst_event1_offer', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/1'), NULL, NULL, NULL, 2000, true),
  ('tst_event1_offer_dropoff_1', 'tst_event1_offer', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_event2_find_pickup_0', 'tst_event2_find', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/1'), NULL, NULL, NULL, 2000, true),
  ('tst_event2_find_dropoff_1', 'tst_event2_find', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_event3_find_pickup_0', 'tst_event3_find', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/1'), NULL, NULL, NULL, 2000, true),
  ('tst_event3_find_dropoff_1', 'tst_event3_find', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false),
  ('tst_paused_find_pickup_0', 'tst_paused_find', 'PICKUP', 'SECTOR', (SELECT "id" FROM "Place" WHERE "code" = 'SECTOR_G-13/2'), NULL, NULL, NULL, 2000, true),
  ('tst_paused_find_dropoff_1', 'tst_paused_find', 'DROPOFF', 'NUST_GENERAL', NULL, NULL, NULL, NULL, 0, false)
ON CONFLICT DO NOTHING;

COMMIT;
