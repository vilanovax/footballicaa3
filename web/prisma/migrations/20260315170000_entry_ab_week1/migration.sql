-- Entry A/B variant + week-1 summary claim flags

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "entryVariant" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "week1SummaryClaimedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "week1SummarySeenAt" TIMESTAMP(3);
