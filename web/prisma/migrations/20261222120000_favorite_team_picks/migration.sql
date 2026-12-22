-- Multi favorite teams + admin-managed picker catalog

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "favoriteClubSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[];

UPDATE "User"
SET "favoriteClubSlugs" = ARRAY["favoriteClubSlug"]
WHERE "favoriteClubSlug" IS NOT NULL
  AND "favoriteClubSlug" <> ''
  AND (
    "favoriteClubSlugs" IS NULL
    OR cardinality("favoriteClubSlugs") = 0
  );

CREATE TABLE IF NOT EXISTS "FavoriteTeamPick" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "titleFa" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FavoriteTeamPick_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "FavoriteTeamPick_slug_key" ON "FavoriteTeamPick"("slug");
CREATE INDEX IF NOT EXISTS "FavoriteTeamPick_isActive_sortOrder_idx" ON "FavoriteTeamPick"("isActive", "sortOrder");

INSERT INTO "FavoriteTeamPick" ("id", "slug", "titleFa", "sortOrder", "isActive", "createdAt", "updatedAt")
VALUES
  ('ftp_persepolis', 'club-persepolis', 'پرسپولیس', 10, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ftp_esteghlal', 'club-esteghlal', 'استقلال', 20, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ftp_barcelona', 'club-barcelona', 'بارسلونا', 30, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ftp_real_madrid', 'club-real-madrid', 'رئال مادرید', 40, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ftp_man_united', 'club-man-united', 'منچستر یونایتد', 50, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ftp_liverpool', 'club-liverpool', 'لیورپول', 60, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ftp_ac_milan', 'club-ac-milan', 'میلان', 70, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;
