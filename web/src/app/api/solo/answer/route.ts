import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isClubRule } from "@/lib/club-path";
import { getGameConfig } from "@/lib/game-config";
import { finishSoloMatch } from "@/lib/solo-finish";
import { higherValuesFromPayload, isHigherSuddenRule } from "@/lib/modes";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

const KEYS = new Set(["A", "B", "C", "D"]);

/**
 * Submit one Solo answer. Server grades. Race-safe via updateMany + txn.
 * When last question answered → finishSoloMatch grants rewards once.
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

    // Soft anti-cheat for Speed: reject answers after session + grace.
    if (match.ruleVersion.startsWith("speed")) {
      const elapsed = Date.now() - match.createdAt.getTime();
      if (elapsed > 70_000) {
        const finished = await finishSoloMatch({ userId: user.id, matchId });
        return NextResponse.json({
          ok: true,
          isCorrect: false,
          correctKey: null,
          score: finished.score,
          done: true,
          rewards: finished.rewards,
          record: finished.record,
          missionsTouched: finished.missionsTouched,
          timedOutSession: true,
        });
      }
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
      // Idempotent replay (double-submit / lost response) — return prior grade.
      const priorQuestion = await prisma.question.findUnique({
        where: { id: turn.questionId },
        select: { correctKey: true, payload: true },
      });
      const answeredCount = await prisma.matchTurn.count({
        where: { matchId, seat: 0, answeredAt: { not: null } },
      });
      const higherSudden = isHigherSuddenRule(match.ruleVersion);
      const reveal = higherSudden ? higherValuesFromPayload(priorQuestion?.payload) : null;
      return NextResponse.json({
        ok: true,
        replay: true,
        isCorrect: Boolean(turn.isCorrect),
        correctKey: priorQuestion?.correctKey ?? null,
        score: player.score,
        done:
          (higherSudden && !turn.isCorrect) ||
          answeredCount >= match.questionCount ||
          match.status !== "PLAYING",
        reveal,
        rewards: null,
        record: null,
        missionsTouched: [],
      });
    }

    const question = await prisma.question.findUnique({
      where: { id: turn.questionId },
      select: { correctKey: true, payload: true },
    });
    if (!question) {
      return NextResponse.json({ ok: false, error: "بانک سؤال ناقص" }, { status: 500 });
    }

    const higherSudden = isHigherSuddenRule(match.ruleVersion);
    const clubPath = isClubRule(match.ruleVersion);
    const timedOut = selectedKey === "TIMEOUT";
    const isCorrect = !timedOut && selectedKey === question.correctKey;
    const scoreDelta = higherSudden ? (isCorrect ? 1 : 0) : isCorrect ? 100 : 0;
    const reveal = higherSudden ? higherValuesFromPayload(question.payload) : null;
    const clubMaxWrongs = clubPath
      ? Math.max(1, Math.min(10, (await getGameConfig()).clubMaxWrongs || 3))
      : 0;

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
      const wrongCount = await tx.matchTurn.count({
        where: {
          matchId,
          seat: 0,
          answeredAt: { not: null },
          isCorrect: false,
        },
      });
      const suddenEnd = higherSudden && !isCorrect;
      const clubLivesDead = clubPath && !isCorrect && wrongCount >= clubMaxWrongs;
      const lastQuestion =
        suddenEnd || clubLivesDead || answeredCount >= match.questionCount;

      return {
        conflict: false as const,
        score: updatedPlayer.score,
        lastQuestion,
        wrongCount,
      };
    });

    if (result.conflict) {
      const again = await prisma.matchTurn.findUnique({
        where: { id: turn.id },
        select: { isCorrect: true, questionId: true },
      });
      const priorQuestion = again
        ? await prisma.question.findUnique({
            where: { id: again.questionId },
            select: { correctKey: true, payload: true },
          })
        : null;
      return NextResponse.json({
        ok: true,
        replay: true,
        isCorrect: Boolean(again?.isCorrect),
        correctKey: priorQuestion?.correctKey ?? null,
        score: player.score,
        done: higherSudden && again?.isCorrect === false,
        reveal: higherSudden ? higherValuesFromPayload(priorQuestion?.payload) : null,
        rewards: null,
        record: null,
        missionsTouched: [],
      });
    }

    // Last question: return the grade immediately so the arena never freezes
    // waiting on mission/vault writes. finalize in the background (idempotent).
    if (result.lastQuestion && higherSudden) {
      const finished = await finishSoloMatch({ userId: user.id, matchId });
      return NextResponse.json({
        ok: true,
        isCorrect,
        correctKey: question.correctKey,
        score: finished.score,
        done: true,
        reveal,
        rewards: finished.rewards,
        record: finished.record,
        missionsTouched: finished.missionsTouched,
      });
    }

    if (result.lastQuestion) {
      // Await finish so the arena can pass accurate best/newRecord to the result page.
      const finished = await finishSoloMatch({ userId: user.id, matchId });
      return NextResponse.json({
        ok: true,
        isCorrect,
        correctKey: question.correctKey,
        score: finished.score,
        done: true,
        wrongCount: result.wrongCount,
        rewards: finished.rewards,
        record: finished.record,
        missionsTouched: finished.missionsTouched,
      });
    }

    return NextResponse.json({
      ok: true,
      isCorrect,
      correctKey: question.correctKey,
      score: result.score,
      done: false,
      wrongCount: result.wrongCount,
      reveal,
      rewards: null,
      record: null,
      missionsTouched: [],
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
