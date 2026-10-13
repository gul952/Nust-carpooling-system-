-- Distances always keep some flexibility: 0 means "exactly this place" (extra sectors, NUST
-- places), NULL means "as far as needed", and any real distance is between 100 m and 30 km.
-- 100 m because map pins are only accurate to about 10-30 m.
ALTER TABLE "TripLocation"
  ADD CONSTRAINT "TripLocation_radius_limits_chk"
    CHECK ("radiusM" IS NULL OR "radiusM" = 0 OR ("radiusM" >= 100 AND "radiusM" <= 30000)),
  -- The anchor point is what a distance is measured from, so it always has one (never exactly 0).
  ADD CONSTRAINT "TripLocation_anchor_radius_chk"
    CHECK (NOT "isPrimary" OR "radiusM" IS NULL OR "radiusM" >= 100);
