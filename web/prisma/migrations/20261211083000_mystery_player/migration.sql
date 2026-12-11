-- AlterTable
ALTER TABLE "GameConfig" ADD COLUMN "mysteryPlayerSoloEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "GameConfig" ADD COLUMN "mysteryPlayerDuelEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "GameConfig" ADD COLUMN "mysteryWrongPenalty" INTEGER NOT NULL DEFAULT 5;

-- CreateTable
CREATE TABLE "Footballer" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "nameEn" TEXT,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lookupKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "nationalityFa" TEXT,
    "positionFa" TEXT,
    "blurbFa" TEXT,
    "imageUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Footballer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MysteryPuzzle" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "footballerId" TEXT NOT NULL,
    "titleFa" TEXT,
    "categorySlug" TEXT NOT NULL DEFAULT 'world_football',
    "difficulty" "QuestionDifficulty" NOT NULL DEFAULT 'MEDIUM',
    "clues" JSONB NOT NULL,
    "wrongAnswerPenalty" INTEGER NOT NULL DEFAULT 5,
    "minimumCorrectScore" INTEGER NOT NULL DEFAULT 5,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "locale" TEXT NOT NULL DEFAULT 'fa',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MysteryPuzzle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MysteryHand" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "puzzleIds" TEXT[],
    "currentIndex" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PLAYING',
    "states" JSONB NOT NULL,
    "totalScore" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MysteryHand_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Footballer_key_key" ON "Footballer"("key");

-- CreateIndex
CREATE INDEX "Footballer_isActive_nameFa_idx" ON "Footballer"("isActive", "nameFa");

-- CreateIndex
CREATE UNIQUE INDEX "MysteryPuzzle_key_key" ON "MysteryPuzzle"("key");

-- CreateIndex
CREATE INDEX "MysteryPuzzle_isPublished_locale_difficulty_idx" ON "MysteryPuzzle"("isPublished", "locale", "difficulty");

-- CreateIndex
CREATE INDEX "MysteryPuzzle_categorySlug_isPublished_idx" ON "MysteryPuzzle"("categorySlug", "isPublished");

-- CreateIndex
CREATE INDEX "MysteryPuzzle_footballerId_idx" ON "MysteryPuzzle"("footballerId");

-- CreateIndex
CREATE UNIQUE INDEX "MysteryHand_matchId_key" ON "MysteryHand"("matchId");

-- CreateIndex
CREATE INDEX "MysteryHand_status_idx" ON "MysteryHand"("status");

-- AddForeignKey
ALTER TABLE "MysteryPuzzle" ADD CONSTRAINT "MysteryPuzzle_footballerId_fkey" FOREIGN KEY ("footballerId") REFERENCES "Footballer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MysteryHand" ADD CONSTRAINT "MysteryHand_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
