-- Admin-managed bot personas + link on MatchPlayer
CREATE TABLE IF NOT EXISTS "BotPersona" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "avatarKey" TEXT NOT NULL DEFAULT 'bot',
    "avatarUrl" TEXT,
    "tier" TEXT NOT NULL,
    "accuracyPct" INTEGER,
    "weight" INTEGER NOT NULL DEFAULT 100,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotPersona_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BotPersona_slug_key" ON "BotPersona"("slug");
CREATE INDEX IF NOT EXISTS "BotPersona_isActive_tier_idx" ON "BotPersona"("isActive", "tier");
CREATE INDEX IF NOT EXISTS "BotPersona_tier_isActive_idx" ON "BotPersona"("tier", "isActive");

ALTER TABLE "MatchPlayer" ADD COLUMN IF NOT EXISTS "botPersonaId" TEXT;

CREATE INDEX IF NOT EXISTS "MatchPlayer_botPersonaId_idx" ON "MatchPlayer"("botPersonaId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'MatchPlayer_botPersonaId_fkey'
  ) THEN
    ALTER TABLE "MatchPlayer"
      ADD CONSTRAINT "MatchPlayer_botPersonaId_fkey"
      FOREIGN KEY ("botPersonaId") REFERENCES "BotPersona"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Match_isBotMatch_updatedAt_idx" ON "Match"("isBotMatch", "updatedAt");
