-- Club Path + shop lifelines + badge showcase

CREATE TYPE "CategoryKind" AS ENUM ('THEME', 'LEAGUE', 'CLUB');

ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "kind" "CategoryKind" NOT NULL DEFAULT 'THEME';

CREATE INDEX IF NOT EXISTS "Category_kind_isActive_sortOrder_idx"
  ON "Category"("kind", "isActive", "sortOrder");

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "cardSkip" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "cardEliminate" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "cardExtraLife" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "GameConfig"
  ADD COLUMN IF NOT EXISTS "clubPathEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "clubMinPool" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS "clubQuestionCount" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS "clubMaxWrongs" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS "clubBadgeTiers" JSONB,
  ADD COLUMN IF NOT EXISTS "shopSkipCoinCost" INTEGER NOT NULL DEFAULT 40,
  ADD COLUMN IF NOT EXISTS "shopEliminateCoinCost" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS "shopExtraLifeCoinCost" INTEGER NOT NULL DEFAULT 55;

ALTER TABLE "Match"
  ADD COLUMN IF NOT EXISTS "categorySlug" TEXT,
  ADD COLUMN IF NOT EXISTS "difficultyFilter" TEXT;

CREATE INDEX IF NOT EXISTS "Match_categorySlug_kind_status_idx"
  ON "Match"("categorySlug", "kind", "status");

CREATE TABLE IF NOT EXISTS "PlayerClubBadge" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "tierCode" TEXT NOT NULL,
  "unlockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlayerClubBadge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PlayerClubBadge_userId_categoryId_tierCode_key"
  ON "PlayerClubBadge"("userId", "categoryId", "tierCode");

CREATE INDEX IF NOT EXISTS "PlayerClubBadge_userId_unlockedAt_idx"
  ON "PlayerClubBadge"("userId", "unlockedAt");

CREATE INDEX IF NOT EXISTS "PlayerClubBadge_categoryId_tierCode_idx"
  ON "PlayerClubBadge"("categoryId", "tierCode");

DO $$ BEGIN
  ALTER TABLE "PlayerClubBadge"
    ADD CONSTRAINT "PlayerClubBadge_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PlayerClubBadge"
    ADD CONSTRAINT "PlayerClubBadge_categoryId_fkey"
    FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
