-- Weekly Category Cup: one featured slug per Tehran week + per-user scores.

CREATE TABLE "WeeklyCupWeek" (
    "weekKey" TEXT NOT NULL,
    "categorySlug" TEXT NOT NULL,
    "titleFa" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeeklyCupWeek_pkey" PRIMARY KEY ("weekKey")
);

CREATE TABLE "WeeklyCupScore" (
    "id" TEXT NOT NULL,
    "weekKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "correctCount" INT NOT NULL DEFAULT 0,
    "attemptCount" INT NOT NULL DEFAULT 0,
    "bestCorrect" INT NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklyCupScore_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WeeklyCupWeek_categorySlug_idx" ON "WeeklyCupWeek"("categorySlug");

CREATE INDEX "WeeklyCupScore_weekKey_correctCount_idx" ON "WeeklyCupScore"("weekKey", "correctCount");

CREATE UNIQUE INDEX "WeeklyCupScore_weekKey_userId_key" ON "WeeklyCupScore"("weekKey", "userId");

ALTER TABLE "WeeklyCupScore" ADD CONSTRAINT "WeeklyCupScore_weekKey_fkey" FOREIGN KEY ("weekKey") REFERENCES "WeeklyCupWeek"("weekKey") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WeeklyCupScore" ADD CONSTRAINT "WeeklyCupScore_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
