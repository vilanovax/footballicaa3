-- Club + club×club pair bank; boards keep a published cell snapshot.

CREATE TABLE "TicTacToeClub" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "titleFa" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'fa',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TicTacToeClub_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TicTacToeClub_key_key" ON "TicTacToeClub"("key");
CREATE INDEX "TicTacToeClub_locale_titleFa_idx" ON "TicTacToeClub"("locale", "titleFa");

CREATE TABLE "TicTacToePair" (
    "id" TEXT NOT NULL,
    "clubLowId" TEXT NOT NULL,
    "clubHighId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TicTacToePair_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TicTacToePair_clubLowId_clubHighId_key" ON "TicTacToePair"("clubLowId", "clubHighId");
CREATE INDEX "TicTacToePair_clubHighId_idx" ON "TicTacToePair"("clubHighId");

ALTER TABLE "TicTacToePair"
  ADD CONSTRAINT "TicTacToePair_clubLowId_fkey"
  FOREIGN KEY ("clubLowId") REFERENCES "TicTacToeClub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TicTacToePair"
  ADD CONSTRAINT "TicTacToePair_clubHighId_fkey"
  FOREIGN KEY ("clubHighId") REFERENCES "TicTacToeClub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TicTacToePairAnswer" (
    "id" TEXT NOT NULL,
    "pairId" TEXT NOT NULL,
    "canonical" TEXT NOT NULL,
    "normalized" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lookupKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    CONSTRAINT "TicTacToePairAnswer_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TicTacToePairAnswer_pairId_idx" ON "TicTacToePairAnswer"("pairId");

ALTER TABLE "TicTacToePairAnswer"
  ADD CONSTRAINT "TicTacToePairAnswer_pairId_fkey"
  FOREIGN KEY ("pairId") REFERENCES "TicTacToePair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TicTacToe" ADD COLUMN "rowClubIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "TicTacToe" ADD COLUMN "colClubIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
