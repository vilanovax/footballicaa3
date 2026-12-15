-- Idempotent weekly podium coin/fan grants for closed Tehran weeks
CREATE TABLE IF NOT EXISTS "WeeklyPodiumPayout" (
    "id" TEXT NOT NULL,
    "weekKey" TEXT NOT NULL,
    "board" TEXT NOT NULL,
    "place" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "coin" INTEGER NOT NULL,
    "fan" INTEGER NOT NULL DEFAULT 0,
    "score" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeeklyPodiumPayout_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WeeklyPodiumPayout_weekKey_board_place_key"
  ON "WeeklyPodiumPayout"("weekKey", "board", "place");

CREATE UNIQUE INDEX IF NOT EXISTS "WeeklyPodiumPayout_weekKey_board_userId_key"
  ON "WeeklyPodiumPayout"("weekKey", "board", "userId");

CREATE INDEX IF NOT EXISTS "WeeklyPodiumPayout_weekKey_board_idx"
  ON "WeeklyPodiumPayout"("weekKey", "board");

CREATE INDEX IF NOT EXISTS "WeeklyPodiumPayout_userId_createdAt_idx"
  ON "WeeklyPodiumPayout"("userId", "createdAt");

ALTER TABLE "WeeklyPodiumPayout"
  ADD CONSTRAINT "WeeklyPodiumPayout_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
