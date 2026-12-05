-- CreateEnum
CREATE TYPE "ContentScope" AS ENUM ('GLOBAL', 'IRAN_ONLY');

-- AlterTable Category
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "scope" "ContentScope" NOT NULL DEFAULT 'GLOBAL';
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "allowedLocales" TEXT[] DEFAULT ARRAY['fa', 'en', 'ar']::TEXT[];
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- AlterTable Question: add stable key
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "key" TEXT;

UPDATE "Question"
SET "key" = 'legacy_' || "id"
WHERE "key" IS NULL;

ALTER TABLE "Question" ALTER COLUMN "key" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "Question_key_key" ON "Question"("key");

-- CreateTable QuestionCategory
CREATE TABLE IF NOT EXISTS "QuestionCategory" (
    "questionId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    CONSTRAINT "QuestionCategory_pkey" PRIMARY KEY ("questionId","categoryId")
);

-- Backfill M2M from old categoryId
INSERT INTO "QuestionCategory" ("questionId", "categoryId")
SELECT "id", "categoryId" FROM "Question"
WHERE "categoryId" IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS "QuestionCategory_categoryId_idx" ON "QuestionCategory"("categoryId");

-- Drop old FK + column
ALTER TABLE "Question" DROP CONSTRAINT IF EXISTS "Question_categoryId_fkey";
DROP INDEX IF EXISTS "Question_isPublished_difficulty_idx";
ALTER TABLE "Question" DROP COLUMN IF EXISTS "categoryId";

CREATE INDEX IF NOT EXISTS "Question_isPublished_difficulty_locale_idx" ON "Question"("isPublished", "difficulty", "locale");

-- FKs for QuestionCategory
DO $$ BEGIN
  ALTER TABLE "QuestionCategory" ADD CONSTRAINT "QuestionCategory_questionId_fkey"
    FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "QuestionCategory" ADD CONSTRAINT "QuestionCategory_categoryId_fkey"
    FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
