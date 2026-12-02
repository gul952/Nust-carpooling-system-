-- Match priorities (what matters most), the "last seen matches" time and the opt-in new-match email.
-- Every statement is IF NOT EXISTS: safe to run by hand in the Neon SQL editor and again later through "DB · Deploy".
ALTER TABLE "Student" ADD COLUMN IF NOT EXISTS "matchPriorities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Student" ADD COLUMN IF NOT EXISTS "matchesSeenAt" TIMESTAMP(3);
ALTER TABLE "Student" ADD COLUMN IF NOT EXISTS "notifyNewMatches" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Student" ADD COLUMN IF NOT EXISTS "matchEmailAt" TIMESTAMP(3);
