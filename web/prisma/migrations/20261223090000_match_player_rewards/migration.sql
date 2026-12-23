-- Snapshot the loot granted to each seat so the result page can read it back.
ALTER TABLE "MatchPlayer" ADD COLUMN "rewardXp" INTEGER;
ALTER TABLE "MatchPlayer" ADD COLUMN "rewardCoin" INTEGER;
ALTER TABLE "MatchPlayer" ADD COLUMN "rewardMoney" INTEGER;
ALTER TABLE "MatchPlayer" ADD COLUMN "rewardFan" INTEGER;
