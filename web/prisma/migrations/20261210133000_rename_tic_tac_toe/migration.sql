-- Rename Grid* tables to TicTacToe*.
ALTER TABLE "GridBoard" RENAME TO "TicTacToe";
ALTER TABLE "GridCell" RENAME TO "TicTacToeCell";
ALTER TABLE "GridAnswer" RENAME TO "TicTacToeAnswer";
ALTER TABLE "GridHand" RENAME TO "TicTacToeHand";
ALTER TABLE "GridMove" RENAME TO "TicTacToeMove";

ALTER TABLE "GameConfig" RENAME COLUMN "gridHandEnabled" TO "ticTacToeEnabled";

ALTER TABLE "TicTacToe" RENAME CONSTRAINT "GridBoard_pkey" TO "TicTacToe_pkey";
ALTER TABLE "TicTacToe" RENAME CONSTRAINT "GridBoard_categoryId_fkey" TO "TicTacToe_categoryId_fkey";
ALTER TABLE "TicTacToeCell" RENAME CONSTRAINT "GridCell_pkey" TO "TicTacToeCell_pkey";
ALTER TABLE "TicTacToeCell" RENAME CONSTRAINT "GridCell_boardId_fkey" TO "TicTacToeCell_boardId_fkey";
ALTER TABLE "TicTacToeAnswer" RENAME CONSTRAINT "GridAnswer_pkey" TO "TicTacToeAnswer_pkey";
ALTER TABLE "TicTacToeAnswer" RENAME CONSTRAINT "GridAnswer_cellId_fkey" TO "TicTacToeAnswer_cellId_fkey";
ALTER TABLE "TicTacToeHand" RENAME CONSTRAINT "GridHand_pkey" TO "TicTacToeHand_pkey";
ALTER TABLE "TicTacToeHand" RENAME CONSTRAINT "GridHand_matchId_fkey" TO "TicTacToeHand_matchId_fkey";
ALTER TABLE "TicTacToeHand" RENAME CONSTRAINT "GridHand_boardId_fkey" TO "TicTacToeHand_boardId_fkey";
ALTER TABLE "TicTacToeMove" RENAME CONSTRAINT "GridMove_pkey" TO "TicTacToeMove_pkey";
ALTER TABLE "TicTacToeMove" RENAME CONSTRAINT "GridMove_handId_fkey" TO "TicTacToeMove_handId_fkey";

ALTER INDEX "GridBoard_key_key" RENAME TO "TicTacToe_key_key";
ALTER INDEX "GridBoard_isPublished_locale_idx" RENAME TO "TicTacToe_isPublished_locale_idx";
ALTER INDEX "GridCell_boardId_index_key" RENAME TO "TicTacToeCell_boardId_index_key";
ALTER INDEX "GridAnswer_cellId_idx" RENAME TO "TicTacToeAnswer_cellId_idx";
ALTER INDEX "GridHand_matchId_key" RENAME TO "TicTacToeHand_matchId_key";
ALTER INDEX "GridHand_status_idx" RENAME TO "TicTacToeHand_status_idx";
ALTER INDEX "GridMove_handId_createdAt_idx" RENAME TO "TicTacToeMove_handId_createdAt_idx";
