-- Retention: daily login streak + comeback reward flags
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "loginStreak" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "loginStreakBest" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastLoginDayKey" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "checkInDayKey" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "comebackAvailable" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "User_lastLoginDayKey_idx" ON "User"("lastLoginDayKey");
