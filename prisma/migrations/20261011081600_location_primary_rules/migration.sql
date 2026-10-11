-- Rules for the location system (Part 5).

-- At most one anchor ("primary") location per trip and role. Partial unique index.
CREATE UNIQUE INDEX "TripLocation_one_primary_per_role_idx"
  ON "TripLocation" ("tripId", "role")
  WHERE "isPrimary";

ALTER TABLE "TripLocation"
  -- Only places a radius can be measured from can be the anchor.
  ADD CONSTRAINT "TripLocation_primary_kind_chk"
    CHECK (NOT "isPrimary" OR "kind" IN ('SECTOR', 'MAP_POINT', 'CUSTOM')),
  -- Map pins and custom places need coordinates, otherwise distance cannot be scored.
  ADD CONSTRAINT "TripLocation_pin_coords_chk"
    CHECK ("kind" NOT IN ('MAP_POINT', 'CUSTOM') OR ("lat" IS NOT NULL AND "lng" IS NOT NULL)),
  -- Privacy: exact coordinates are stored only for pins and custom places. Sectors and NUST
  -- places are referenced through Place and carry no private coordinates of their own.
  ADD CONSTRAINT "TripLocation_private_coords_chk"
    CHECK ("kind" IN ('MAP_POINT', 'CUSTOM') OR ("lat" IS NULL AND "lng" IS NULL));
