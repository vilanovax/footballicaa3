-- Tactical duel: alternate category picks, round goals, per-category player records.

CREATE TABLE "MatchTactic" (
    "matchId" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "actorSeat" INTEGER NOT NULL,
    "roundIndex" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MatchTactic_pkey" PRIMARY KEY ("matchId")
);

CREATE TABLE "MatchRound" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "pickerSeat" INTEGER NOT NULL,
    "categoryId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "correct0" INTEGER,
    "correct1" INTEGER,
    "goalSeat" INTEGER,
    "questionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "MatchRound_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MatchRoundOffer" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "roundIndex" INTEGER NOT NULL,
    "categoryId" TEXT NOT NULL,

    CONSTRAINT "MatchRoundOffer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlayerCategoryStat" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "roundsPlayed" INTEGER NOT NULL DEFAULT 0,
    "roundsWon" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerCategoryStat_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MatchRound_matchId_index_key" ON "MatchRound"("matchId", "index");
CREATE INDEX "MatchRound_categoryId_idx" ON "MatchRound"("categoryId");

CREATE UNIQUE INDEX "MatchRoundOffer_matchId_roundIndex_categoryId_key" ON "MatchRoundOffer"("matchId", "roundIndex", "categoryId");
CREATE INDEX "MatchRoundOffer_matchId_roundIndex_idx" ON "MatchRoundOffer"("matchId", "roundIndex");

CREATE UNIQUE INDEX "PlayerCategoryStat_userId_categoryId_key" ON "PlayerCategoryStat"("userId", "categoryId");
CREATE INDEX "PlayerCategoryStat_categoryId_correctCount_idx" ON "PlayerCategoryStat"("categoryId", "correctCount");
CREATE INDEX "PlayerCategoryStat_userId_roundsWon_idx" ON "PlayerCategoryStat"("userId", "roundsWon");

ALTER TABLE "MatchTactic" ADD CONSTRAINT "MatchTactic_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MatchRound" ADD CONSTRAINT "MatchRound_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MatchRound" ADD CONSTRAINT "MatchRound_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MatchRoundOffer" ADD CONSTRAINT "MatchRoundOffer_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MatchRoundOffer" ADD CONSTRAINT "MatchRoundOffer_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlayerCategoryStat" ADD CONSTRAINT "PlayerCategoryStat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlayerCategoryStat" ADD CONSTRAINT "PlayerCategoryStat_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
