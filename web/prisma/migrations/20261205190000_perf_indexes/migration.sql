-- Performance indexes for duel maintenance / matchmaking / leaderboards
CREATE INDEX IF NOT EXISTS "Match_status_kind_deadlineAt_idx" ON "Match"("status", "kind", "deadlineAt");
CREATE INDEX IF NOT EXISTS "Match_kind_status_updatedAt_idx" ON "Match"("kind", "status", "updatedAt");
CREATE INDEX IF NOT EXISTS "User_ratingClassic_idx" ON "User"("ratingClassic");
CREATE INDEX IF NOT EXISTS "User_xp_idx" ON "User"("xp");
