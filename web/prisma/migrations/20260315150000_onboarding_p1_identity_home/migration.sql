-- P1: favorite club + first official match timestamp

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "favoriteClubSlug" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "firstOfficialMatchAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "User_favoriteClubSlug_idx" ON "User"("favoriteClubSlug");
