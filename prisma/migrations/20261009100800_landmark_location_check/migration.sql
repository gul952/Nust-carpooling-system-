-- NUST_LANDMARK locations (library, cafeterias, metro station...) reference a seeded Place,
-- like gates and departments. Kept separate from the migration that adds the enum value:
-- Postgres cannot use a newly added enum value in the same transaction.
ALTER TABLE "TripLocation" DROP CONSTRAINT "TripLocation_kind_fields_chk";

ALTER TABLE "TripLocation"
  ADD CONSTRAINT "TripLocation_kind_fields_chk" CHECK (
    ("kind" = 'NUST_GENERAL' AND "placeId" IS NULL)
    OR ("kind" IN ('NUST_GATE', 'NUST_DEPARTMENT', 'NUST_LANDMARK', 'SECTOR') AND "placeId" IS NOT NULL)
    OR ("kind" = 'MAP_POINT' AND "lat" IS NOT NULL AND "lng" IS NOT NULL)
    OR ("kind" = 'CUSTOM' AND "label" IS NOT NULL)
  );
