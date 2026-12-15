-- Play First onboarding: demo session + one-time welcome reward flags on User

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "welcomeRewardClaimedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "demoScore" INTEGER;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "demoCompletedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "onboardingCompletedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "OnboardingDemo" (
    "id" TEXT NOT NULL,
    "questionIds" TEXT[],
    "selectedKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PLAYING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),
    "claimedUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OnboardingDemo_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "OnboardingDemo_status_expiresAt_idx" ON "OnboardingDemo"("status", "expiresAt");
CREATE INDEX IF NOT EXISTS "OnboardingDemo_claimedUserId_idx" ON "OnboardingDemo"("claimedUserId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'OnboardingDemo_claimedUserId_fkey'
  ) THEN
    ALTER TABLE "OnboardingDemo"
      ADD CONSTRAINT "OnboardingDemo_claimedUserId_fkey"
      FOREIGN KEY ("claimedUserId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
