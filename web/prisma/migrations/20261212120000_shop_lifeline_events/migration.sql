-- AlterTable
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "shopEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "shopStarterSkip" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "shopStarterEliminate" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "shopStarterExtraLife" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE IF NOT EXISTS "ShopLifelineEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "coinSpent" INTEGER NOT NULL DEFAULT 0,
    "matchId" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShopLifelineEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ShopLifelineEvent_createdAt_idx" ON "ShopLifelineEvent"("createdAt");
CREATE INDEX IF NOT EXISTS "ShopLifelineEvent_kind_action_idx" ON "ShopLifelineEvent"("kind", "action");
CREATE INDEX IF NOT EXISTS "ShopLifelineEvent_action_createdAt_idx" ON "ShopLifelineEvent"("action", "createdAt");
CREATE INDEX IF NOT EXISTS "ShopLifelineEvent_userId_createdAt_idx" ON "ShopLifelineEvent"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ShopLifelineEvent_matchId_idx" ON "ShopLifelineEvent"("matchId");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "ShopLifelineEvent"
    ADD CONSTRAINT "ShopLifelineEvent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
