-- AlterTable
ALTER TABLE "GameConfig" ADD COLUMN     "gridHandEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "GridBoard" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "titleFa" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'fa',
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "categoryId" TEXT,
    "rowLabels" TEXT[],
    "colLabels" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GridBoard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GridCell" (
    "id" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,

    CONSTRAINT "GridCell_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GridAnswer" (
    "id" TEXT NOT NULL,
    "cellId" TEXT NOT NULL,
    "canonical" TEXT NOT NULL,
    "normalized" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lookupKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "GridAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GridHand" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "nextSeat" INTEGER NOT NULL DEFAULT 0,
    "owners" JSONB NOT NULL,
    "claimedNames" JSONB NOT NULL,
    "usedNormalized" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "dryStreak" INTEGER NOT NULL DEFAULT 0,
    "goalSeat" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GridHand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GridMove" (
    "id" TEXT NOT NULL,
    "handId" TEXT NOT NULL,
    "seat" INTEGER NOT NULL,
    "cellIndex" INTEGER NOT NULL,
    "rawName" TEXT NOT NULL,
    "accepted" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GridMove_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GridBoard_key_key" ON "GridBoard"("key");

-- CreateIndex
CREATE INDEX "GridBoard_isPublished_locale_idx" ON "GridBoard"("isPublished", "locale");

-- CreateIndex
CREATE UNIQUE INDEX "GridCell_boardId_index_key" ON "GridCell"("boardId", "index");

-- CreateIndex
CREATE INDEX "GridAnswer_cellId_idx" ON "GridAnswer"("cellId");

-- CreateIndex
CREATE UNIQUE INDEX "GridHand_matchId_key" ON "GridHand"("matchId");

-- CreateIndex
CREATE INDEX "GridHand_status_idx" ON "GridHand"("status");

-- CreateIndex
CREATE INDEX "GridMove_handId_createdAt_idx" ON "GridMove"("handId", "createdAt");

-- AddForeignKey
ALTER TABLE "GridBoard" ADD CONSTRAINT "GridBoard_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GridCell" ADD CONSTRAINT "GridCell_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "GridBoard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GridAnswer" ADD CONSTRAINT "GridAnswer_cellId_fkey" FOREIGN KEY ("cellId") REFERENCES "GridCell"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GridHand" ADD CONSTRAINT "GridHand_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GridHand" ADD CONSTRAINT "GridHand_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "GridBoard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GridMove" ADD CONSTRAINT "GridMove_handId_fkey" FOREIGN KEY ("handId") REFERENCES "GridHand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

