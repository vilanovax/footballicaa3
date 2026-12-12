-- Club Path: Seven Khans progress checkpoint

CREATE TABLE IF NOT EXISTS "PlayerClubProgress" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "clearedKhans" INTEGER NOT NULL DEFAULT 0,
  "correctCount" INTEGER NOT NULL DEFAULT 0,
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlayerClubProgress_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PlayerClubProgress_userId_categoryId_key"
  ON "PlayerClubProgress"("userId", "categoryId");

CREATE INDEX IF NOT EXISTS "PlayerClubProgress_userId_clearedKhans_idx"
  ON "PlayerClubProgress"("userId", "clearedKhans");

CREATE INDEX IF NOT EXISTS "PlayerClubProgress_categoryId_clearedKhans_idx"
  ON "PlayerClubProgress"("categoryId", "clearedKhans");

DO $$ BEGIN
  ALTER TABLE "PlayerClubProgress"
    ADD CONSTRAINT "PlayerClubProgress_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PlayerClubProgress"
    ADD CONSTRAINT "PlayerClubProgress_categoryId_fkey"
    FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
