-- Trips can be saved as DRAFT while the wizard is still collecting information (schedule first,
-- then locations, vehicle and fare). Incomplete data is allowed ONLY for drafts: a trip cannot be
-- ACTIVE or INACTIVE (i.e. matchable) unless its fare range and role-specific fields are present.
-- Kept separate from the migration that adds the enum value (Postgres cannot use a new enum
-- value in the transaction that adds it).

ALTER TABLE "Trip"
  DROP CONSTRAINT "Trip_fare_range_chk",
  DROP CONSTRAINT "Trip_role_fields_chk";

ALTER TABLE "Trip"
  -- Fare is both-or-neither, and a valid range when present.
  ADD CONSTRAINT "Trip_fare_range_chk" CHECK (
    ("fareMin" IS NULL AND "fareMax" IS NULL)
    OR ("fareMin" IS NOT NULL AND "fareMax" IS NOT NULL AND "fareMin" >= 0 AND "fareMax" >= "fareMin")
  ),
  -- Fields that belong to the other role must always be empty.
  ADD CONSTRAINT "Trip_role_fields_chk" CHECK (
    ("role" = 'OFFER' AND "vehiclePreference" IS NULL)
    OR ("role" = 'FIND' AND "vehicleType" IS NULL AND "totalSeats" IS NULL AND "seatsAvailable" IS NULL)
  ),
  -- Anything that can be matched must be complete.
  ADD CONSTRAINT "Trip_complete_when_live_chk" CHECK (
    "status" = 'DRAFT'
    OR (
      "fareMin" IS NOT NULL
      AND (
        ("role" = 'OFFER' AND "vehicleType" IS NOT NULL AND "totalSeats" IS NOT NULL AND "seatsAvailable" IS NOT NULL)
        OR ("role" = 'FIND' AND "vehiclePreference" IS NOT NULL)
      )
    )
  );
