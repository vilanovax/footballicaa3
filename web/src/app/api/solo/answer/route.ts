import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { loadBalanceConfig, soloRewards } from "@/lib/balance";
import { completeDailyAttempt, dailyRewardBundle } from "@/lib/daily";
import {
  bumpMissions,
  syncUserLevel,
  updateSoloBestScore,
} from "@/lib/missions";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

const KEYS = new Set(["A", "B", "C", "D"]);

/**
 * Submit one Solo answer. Server grades. Race-safe via updateMany + txn.
 * When last question answered → completes match and grants Ship rewards once.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("solo-answer", req, user.id), 120, 60_000);

    const body = (await req.json()) as {
      matchId?: string;
      questionIndex?: number;
      selectedKey?: string;
      timeMs?: number;
    };

    const matchId = body.matchId ?? "";
    const questionIndex = body.questionIndex;
    const selectedKey = (body.selectedKey ?? "").toUpperCase();
    const timeMs = typeof body.timeMs === "number" ? body.timeMs : null;

    if (!matchId || questionIndex === undefined || questionIndex < 0) {
      return NextResponse.json({ ok: false, error: "پارامتر ناقص" }, { status: 400 });
    }
    if (!KEYS.has(selectedKey) && selectedKey !== "TIMEOUT") {
      return NextResponse.json({ ok: false, error: "گزینه نامعتبر" }, { status: 400 });
    }

    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        players: { where: { userId: user.id, seat: 0 } },
      },
    });

    if (!match || match.kind !== "SOLO" || match.players.length === 0) {
      return NextResponse.json({ ok: false, error: "مچ پیدا نشد" }, { status: 404 });
    }
    if (match.status !== "PLAYING") {
      return NextResponse.json({ ok: false, error: "مچ تمام شده" }, { status: 400 });
    }

    const player = match.players[0]!;
    const turn = await prisma.matchTurn.findUnique({
      where: {
        matchId_seat_questionIndex: {
          matchId,
          seat: 0,
          questionIndex,
        },
      },
    });

    if (!turn) {
      return NextResponse.json({ ok: false, error: "سؤال پیدا نشد" }, { status: 404 });
    }
    if (turn.answeredAt) {
      return NextResponse.json({ ok: false, error: "قبلاً پاسخ داده شده" }, { status: 409 });
    }

    const question = await prisma.question.findUnique({
      where: { id: turn.questionId },
      select: { correctKey: true },
    });
    if (!question) {
      return NextResponse.json({ ok: false, error: "بانک سؤال ناقص" }, { status: 500 });
    }

    const timedOut = selectedKey === "TIMEOUT";
    const isCorrect = !timedOut && selectedKey === question.correctKey;
    const scoreDelta = isCorrect ? 100 : 0;

    const result = await prisma.$transaction(async (tx) => {
      const claimed = await tx.matchTurn.updateMany({
        where: { id: turn.id, answeredAt: null },
        data: {
          selectedKey: timedOut ? null : selectedKey,
          isCorrect,
          answeredAt: new Date(),
          timeMs,
        },
      });

      if (claimed.count === 0) {
        return { conflict: true as const };
      }

      const updatedPlayer = await tx.matchPlayer.update({
        where: { id: player.id },
        data: { score: { increment: scoreDelta } },
      });

      const answeredCount = await tx.matchTurn.count({
        where: { matchId, seat: 0, answeredAt: { not: null } },
      });
      const done = answeredCount >= match.questionCount;

      let rewards: { xp: number; coin: number; money: number; fan: number } | null = null;

      if (done) {
        const completed = await tx.match.updateMany({
          where: { id: match.id, status: "PLAYING" },
          data: { status: "COMPLETED" },
        });

        if (completed.count === 1) {
          const correctCount = await tx.matchTurn.count({
            where: { matchId, seat: 0, isCorrect: true },
          });
          const isDaily = match.ruleVersion.startsWith("daily");
          if (isDaily) {
            rewards = await dailyRewardBundle(correctCount);
          } else {
            const balance = await loadBalanceConfig();
            rewards = soloRewards(correctCount, balance);
          }

          await tx.matchPlayer.update({
            where: { id: player.id },
            data: { finished: true },
          });
          await tx.user.update({
            where: { id: user.id },
            data: {
              xp: { increment: rewards.xp },
              coin: { increment: rewards.coin },
              money: { increment: rewards.money },
              ...(rewards.fan > 0 ? { fan: { increment: rewards.fan } } : {}),
            },
          });
        }
      }

      return {
        conflict: false as const,
        score: updatedPlayer.score,
        done,
        rewards,
      };
    });

    if (result.conflict) {
      return NextResponse.json({ ok: false, error: "قبلاً پاسخ داده شده" }, { status: 409 });
    }

    let record: { updated: boolean; soloBestScore: number } | null = null;
    let missionsTouched: string[] = [];
    if (result.done && result.rewards) {
      const correctCount = await prisma.matchTurn.count({
        where: { matchId, seat: 0, isCorrect: true },
      });
      const rule = match.ruleVersion || "classic-v1";
      const isDaily = rule.startsWith("daily");
      const isClassic = rule.startsWith("classic") || rule.includes("classic");
      const isCareer = rule.includes("career");
      const isHigher = rule.includes("higher");
      const isMissing = rule.includes("missing");
      const isKit = rule.includes("kit") && !rule.includes("logo");
      const isLogo = rule.includes("logo");
      const isSilhouette = rule.includes("silhouette");
      const isStadium = rule.includes("stadium");

      if (isDaily) {
        await completeDailyAttempt({
          userId: user.id,
          matchId,
          score: result.score,
          correctCount,
        });
      }

      if (isClassic && !isDaily) {
        record = await updateSoloBestScore(user.id, result.score);
      }

      const bumped = await bumpMissions(user.id, {
        classicMatch: isClassic && !isDaily ? 1 : 0,
        careerMatch: isCareer && !isDaily ? 1 : 0,
        higherMatch: isHigher && !isDaily ? 1 : 0,
        missingMatch: isMissing && !isDaily ? 1 : 0,
        kitMatch: isKit && !isDaily ? 1 : 0,
        logoMatch: isLogo && !isDaily ? 1 : 0,
        silhouetteMatch: isSilhouette && !isDaily ? 1 : 0,
        stadiumMatch: isStadium && !isDaily ? 1 : 0,
        contentModeMatch:
          (isCareer ||
            isHigher ||
            isMissing ||
            isKit ||
            isLogo ||
            isSilhouette ||
            isStadium) &&
          !isDaily
            ? 1
            : 0,
        dailyChallenge: isDaily ? 1 : 0,
        correctAnswers: correctCount,
        soloScore: isClassic && !isDaily ? result.score : undefined,
      });
      missionsTouched = bumped.touched;
      await syncUserLevel(user.id);
    }

    return NextResponse.json({
      ok: true,
      isCorrect,
      correctKey: question.correctKey,
      score: result.score,
      done: result.done,
      rewards: result.rewards,
      record,
      missionsTouched,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) < 500
    ) {
      return securityErrorResponse(error);
    }
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
