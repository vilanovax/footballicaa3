import { prisma } from "@/lib/db";
import { isCategoryRivalRule } from "@/lib/duel/category-rival";
import { isTacticalRule } from "@/lib/duel/tactical";
import { isMysteryRule } from "@/lib/mystery/types";

/**
 * Credit each answered question to every active category on that question.
 * Call only on the first successful finish so retries do not double-count.
 */
export async function recordAnsweredCategoryStats(opts: {
  userId: string;
  matchId: string;
  seat: number;
}) {
  const turns = await prisma.matchTurn.findMany({
    where: {
      matchId: opts.matchId,
      seat: opts.seat,
      answeredAt: { not: null },
    },
    select: { questionId: true, isCorrect: true },
  });
  if (turns.length === 0) return;

  const questionIds = [...new Set(turns.map((turn) => turn.questionId))];
  const links = await prisma.questionCategory.findMany({
    where: {
      questionId: { in: questionIds },
      category: { isActive: true },
    },
    select: { questionId: true, categoryId: true },
  });
  if (links.length === 0) return;

  const categoriesByQuestion = new Map<string, string[]>();
  for (const link of links) {
    const list = categoriesByQuestion.get(link.questionId) ?? [];
    list.push(link.categoryId);
    categoriesByQuestion.set(link.questionId, list);
  }

  const totals = new Map<string, { attempts: number; correct: number }>();
  for (const turn of turns) {
    const categoryIds = categoriesByQuestion.get(turn.questionId) ?? [];
    for (const categoryId of categoryIds) {
      const current = totals.get(categoryId) ?? { attempts: 0, correct: 0 };
      current.attempts += 1;
      if (turn.isCorrect) current.correct += 1;
      totals.set(categoryId, current);
    }
  }

  for (const [categoryId, total] of totals) {
    await prisma.playerCategoryStat.upsert({
      where: {
        userId_categoryId: { userId: opts.userId, categoryId },
      },
      create: {
        userId: opts.userId,
        categoryId,
        attemptCount: total.attempts,
        correctCount: total.correct,
      },
      update: {
        attemptCount: { increment: total.attempts },
        correctCount: { increment: total.correct },
      },
    });
  }
}

/** Tactical and category-rival already write stats while the match is played. */
export async function recordClassicDuelCategoryStats(
  matchId: string,
  ruleVersion: string | null | undefined,
) {
  if (
    isTacticalRule(ruleVersion) ||
    isCategoryRivalRule(ruleVersion) ||
    isMysteryRule(ruleVersion)
  ) {
    return;
  }
  const players = await prisma.matchPlayer.findMany({
    where: { matchId, isBot: false, userId: { not: null } },
    select: { userId: true, seat: true },
  });
  for (const player of players) {
    if (!player.userId) continue;
    await recordAnsweredCategoryStats({
      userId: player.userId,
      matchId,
      seat: player.seat,
    });
  }
}
