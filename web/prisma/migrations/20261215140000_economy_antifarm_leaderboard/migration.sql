-- Anti-farm + vision reward knobs + weekly podium display amounts
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "friendlyDailyFullCoinMatches" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "soloRecordCoinBonus" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "visionXpBase" INTEGER NOT NULL DEFAULT 25;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "visionXpPerCorrect" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "visionCoinMinCorrect" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "visionCoinBase" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "visionCoinPerCorrect" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "weeklyPodiumCoin1" INTEGER NOT NULL DEFAULT 100;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "weeklyPodiumCoin2" INTEGER NOT NULL DEFAULT 60;
ALTER TABLE "GameConfig" ADD COLUMN IF NOT EXISTS "weeklyPodiumCoin3" INTEGER NOT NULL DEFAULT 40;

-- Rebalance Solo (low coin) + Ranked (primary coin source) on the default row
UPDATE "GameConfig"
SET
  "soloCoinBase" = 2,
  "soloCoinPerCorrect" = 0,
  "rankedXpBonus" = 20,
  "rankedCoinBonus" = 10
WHERE id = 'default';
