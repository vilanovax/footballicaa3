-- AlterTable
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "disabledSoloModes" TEXT[] DEFAULT ARRAY[]::TEXT[];
