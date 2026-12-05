-- Private/custom friendly duel invite codes
ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "isPrivate" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "inviteCode" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Match_inviteCode_key" ON "Match"("inviteCode");
CREATE INDEX IF NOT EXISTS "Match_isPrivate_status_updatedAt_idx" ON "Match"("isPrivate", "status", "updatedAt");
