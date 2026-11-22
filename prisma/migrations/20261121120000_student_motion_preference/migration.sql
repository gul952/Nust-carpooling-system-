-- The student's own choice for the map animation (true = on, false = off, NULL = never chosen).
-- Additive and nullable, so the live site keeps working before and after this runs.
-- IF NOT EXISTS: safe to run by hand in the Neon SQL editor and again later through "DB · Deploy".
ALTER TABLE "Student" ADD COLUMN IF NOT EXISTS "motionOn" BOOLEAN;
