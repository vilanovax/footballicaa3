-- Phase 08: Daily Challenge attempts (1 per Tehran day)

CREATE TABLE IF NOT EXISTS "DailyAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "template" "QuestionTemplate" NOT NULL,
    "categorySlug" TEXT,
    "matchId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLAYING',
    "score" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "DailyAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DailyAttempt_userId_dayKey_key" ON "DailyAttempt"("userId", "dayKey");
CREATE INDEX IF NOT EXISTS "DailyAttempt_dayKey_status_idx" ON "DailyAttempt"("dayKey", "status");

DO $$ BEGIN
  ALTER TABLE "DailyAttempt" ADD CONSTRAINT "DailyAttempt_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
