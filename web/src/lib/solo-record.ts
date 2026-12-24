import { prisma } from "@/lib/db";
import { isHigherSuddenRule } from "@/lib/modes";

/** Personal best for one solo rule. Classic keeps the stored lifetime record. */
export async function soloModeBest(userId: string, ruleVersion: string) {
  if (isHigherSuddenRule(ruleVersion) && !ruleVersion.includes("duel")) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { higherBestStreak: true },
    });
    return user?.higherBestStreak ?? 0;
  }

  const classic =
    ruleVersion.startsWith("classic") ||
    ruleVersion.includes("classic") ||
    ruleVersion.startsWith("weekly");
  if (classic && !ruleVersion.startsWith("classic-club")) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { soloBestScore: true },
    });
    return user?.soloBestScore ?? 0;
  }

  const best = await prisma.matchPlayer.aggregate({
    where: {
      userId,
      finished: true,
      match: {
        kind: "SOLO",
        status: "COMPLETED",
        ruleVersion,
      },
    },
    _max: { score: true },
  });
  return best._max.score ?? 0;
}
