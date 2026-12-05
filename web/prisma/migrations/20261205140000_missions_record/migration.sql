-- AlterTable
ALTER TABLE "User" ADD COLUMN "soloBestScore" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "MissionDefinition" ADD COLUMN "metric" TEXT NOT NULL DEFAULT 'classic_match';
ALTER TABLE "MissionDefinition" ADD COLUMN "metricValue" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "UserMission" ADD COLUMN "claimed" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "UserMission_userId_periodKey_idx" ON "UserMission"("userId", "periodKey");
