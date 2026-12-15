-- NUST Carpool: removes the test accounts added by docs/test-accounts/seed.sql.
--
-- It deletes every student whose address ends in @carpool-test.seecs.edu.pk, together with their trips,
-- schedules, places, requests and carpools, login sessions and codes (all of those follow the student
-- automatically). Seats that a test carpool had taken disappear with the test trip. Real students are
-- never touched, and a request between a real student and a test account is simply removed.
--
-- Safe to run when nothing was added, and safe to run more than once.

BEGIN;

-- Audit rows written BY a test account (only possible if one was made an administrator while
-- testing) would otherwise block the delete below. Actions done TO test accounts are kept.
DELETE FROM "AdminAction" WHERE "adminId" IN
  (SELECT "id" FROM "Student" WHERE "email" LIKE '%@carpool-test.seecs.edu.pk');

DELETE FROM "Student" WHERE "email" LIKE '%@carpool-test.seecs.edu.pk';

COMMIT;
