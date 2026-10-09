-- AlterEnum
ALTER TYPE "LocationKind" ADD VALUE 'NUST_LANDMARK';

-- AlterEnum
ALTER TYPE "PlaceKind" ADD VALUE 'NUST_LANDMARK';

-- AlterTable
ALTER TABLE "Place" ADD COLUMN     "verified" BOOLEAN NOT NULL DEFAULT false;
