-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "DegreeLevel" AS ENUM ('BACHELORS', 'MASTERS');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('STUDENT', 'ADMIN');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'REMOVED');

-- CreateEnum
CREATE TYPE "ParticipationMode" AS ENUM ('OFFER', 'FIND', 'EITHER');

-- CreateEnum
CREATE TYPE "TripRole" AS ENUM ('OFFER', 'FIND');

-- CreateEnum
CREATE TYPE "TripType" AS ENUM ('REGULAR', 'ONE_TIME');

-- CreateEnum
CREATE TYPE "TripDirection" AS ENUM ('TO_NUST', 'FROM_NUST', 'BOTH');

-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "Day" AS ENUM ('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN');

-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('CAR', 'MOTORBIKE');

-- CreateEnum
CREATE TYPE "VehiclePreference" AS ENUM ('CAR', 'MOTORBIKE', 'EITHER');

-- CreateEnum
CREATE TYPE "PlaceKind" AS ENUM ('SECTOR', 'NUST_GATE', 'NUST_DEPARTMENT');

-- CreateEnum
CREATE TYPE "LocationRole" AS ENUM ('PICKUP', 'DROPOFF');

-- CreateEnum
CREATE TYPE "LocationKind" AS ENUM ('NUST_GENERAL', 'NUST_GATE', 'NUST_DEPARTMENT', 'SECTOR', 'MAP_POINT', 'CUSTOM');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('SYSTEM_SUGGESTED', 'REQUEST_SENT', 'PENDING', 'DECLINED', 'MUTUALLY_ACCEPTED', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MatchSource" AS ENUM ('SYSTEM_SUGGESTED', 'STUDENT_REQUESTED', 'ADMIN_CREATED');

-- CreateTable
CREATE TABLE "Department" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "Place" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "PlaceKind" NOT NULL,
    "name" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "Place_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Student" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "departmentCode" TEXT NOT NULL,
    "batch" INTEGER NOT NULL,
    "degreeLevel" "DegreeLevel" NOT NULL,
    "gender" "Gender" NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'STUDENT',
    "accountStatus" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "mode" "ParticipationMode",
    "emailVerifiedAt" TIMESTAMP(3),
    "passwordHash" TEXT,
    "removedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailVerification" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trip" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "role" "TripRole" NOT NULL,
    "tripType" "TripType" NOT NULL,
    "direction" "TripDirection" NOT NULL,
    "status" "TripStatus" NOT NULL DEFAULT 'ACTIVE',
    "eventName" TEXT,
    "eventDate" DATE,
    "vehicleType" "VehicleType",
    "totalSeats" INTEGER,
    "seatsAvailable" INTEGER,
    "vehiclePreference" "VehiclePreference",
    "fareMin" INTEGER NOT NULL,
    "fareMax" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduleSlot" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "day" "Day",
    "goingMinutes" INTEGER,
    "leavingMinutes" INTEGER,
    "goingFlexMinutes" INTEGER,
    "leavingFlexMinutes" INTEGER,

    CONSTRAINT "ScheduleSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripLocation" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "role" "LocationRole" NOT NULL,
    "kind" "LocationKind" NOT NULL,
    "placeId" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "label" TEXT,
    "radiusM" INTEGER,

    CONSTRAINT "TripLocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Match" (
    "id" TEXT NOT NULL,
    "providerTripId" TEXT NOT NULL,
    "seekerTripId" TEXT NOT NULL,
    "providerStudentId" TEXT NOT NULL,
    "seekerStudentId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "scoreDetails" JSONB,
    "explanation" JSONB,
    "source" "MatchSource" NOT NULL,
    "status" "MatchStatus" NOT NULL,
    "requestedById" TEXT,
    "providerAcceptedAt" TIMESTAMP(3),
    "seekerAcceptedAt" TIMESTAMP(3),
    "requestedAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Match_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAction" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "targetId" TEXT,
    "action" TEXT NOT NULL,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Place_code_key" ON "Place"("code");

-- CreateIndex
CREATE INDEX "Place_kind_idx" ON "Place"("kind");

-- CreateIndex
CREATE UNIQUE INDEX "Student_email_key" ON "Student"("email");

-- CreateIndex
CREATE INDEX "Student_accountStatus_gender_idx" ON "Student"("accountStatus", "gender");

-- CreateIndex
CREATE INDEX "Student_departmentCode_batch_idx" ON "Student"("departmentCode", "batch");

-- CreateIndex
CREATE INDEX "EmailVerification_studentId_idx" ON "EmailVerification"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_studentId_idx" ON "Session"("studentId");

-- CreateIndex
CREATE INDEX "Trip_studentId_idx" ON "Trip"("studentId");

-- CreateIndex
CREATE INDEX "Trip_status_role_tripType_idx" ON "Trip"("status", "role", "tripType");

-- CreateIndex
CREATE INDEX "Trip_eventDate_idx" ON "Trip"("eventDate");

-- CreateIndex
CREATE INDEX "ScheduleSlot_tripId_idx" ON "ScheduleSlot"("tripId");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduleSlot_tripId_day_key" ON "ScheduleSlot"("tripId", "day");

-- CreateIndex
CREATE INDEX "TripLocation_tripId_role_idx" ON "TripLocation"("tripId", "role");

-- CreateIndex
CREATE INDEX "TripLocation_placeId_idx" ON "TripLocation"("placeId");

-- CreateIndex
CREATE INDEX "Match_providerStudentId_status_idx" ON "Match"("providerStudentId", "status");

-- CreateIndex
CREATE INDEX "Match_seekerStudentId_status_idx" ON "Match"("seekerStudentId", "status");

-- CreateIndex
CREATE INDEX "Match_status_score_idx" ON "Match"("status", "score");

-- CreateIndex
CREATE UNIQUE INDEX "Match_providerTripId_seekerTripId_key" ON "Match"("providerTripId", "seekerTripId");

-- CreateIndex
CREATE INDEX "AdminAction_adminId_idx" ON "AdminAction"("adminId");

-- CreateIndex
CREATE INDEX "AdminAction_targetId_idx" ON "AdminAction"("targetId");

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_departmentCode_fkey" FOREIGN KEY ("departmentCode") REFERENCES "Department"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailVerification" ADD CONSTRAINT "EmailVerification_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleSlot" ADD CONSTRAINT "ScheduleSlot_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripLocation" ADD CONSTRAINT "TripLocation_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripLocation" ADD CONSTRAINT "TripLocation_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_providerTripId_fkey" FOREIGN KEY ("providerTripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_seekerTripId_fkey" FOREIGN KEY ("seekerTripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAction" ADD CONSTRAINT "AdminAction_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAction" ADD CONSTRAINT "AdminAction_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;
