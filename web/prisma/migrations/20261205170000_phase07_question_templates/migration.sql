-- Phase 07: multi-format question templates + payload

CREATE TYPE "QuestionTemplate" AS ENUM ('CLASSIC_MCQ', 'CAREER_PATH', 'HIGHER_LOWER', 'MISSING_XI', 'VISUAL_ASSET');

ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "template" "QuestionTemplate" NOT NULL DEFAULT 'CLASSIC_MCQ';
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "payload" JSONB;

CREATE INDEX IF NOT EXISTS "Question_isPublished_template_locale_idx" ON "Question"("isPublished", "template", "locale");
