import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { FALLBACK_DEMO_QUESTIONS, resolveCorrectKey } from "@/lib/onboarding";
import { recordProductEvent } from "@/lib/product-events";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

const KEYS = new Set(["A", "B", "C", "D"]);

async function optionText(questionId: string, key: string): Promise<string | null> {
  const fallback = FALLBACK_DEMO_QUESTIONS.find((q) => q.id === questionId);
  if (fallback) {
    if (key === "A") return fallback.optionA;
    if (key === "B") return fallback.optionB;
    if (key === "C") return fallback.optionC;
    if (key === "D") return fallback.optionD;
    return null;
  }
  const row = await prisma.question.findUnique({
    where: { id: questionId },
    select: { optionA: true, optionB: true, optionC: true, optionD: true },
  });
  if (!row) return null;
  if (key === "A") return row.optionA;
  if (key === "B") return row.optionB;
  if (key === "C") return row.optionC;
  if (key === "D") return row.optionD;
  return null;
}

/**
 * Grade one demo answer; reveal correct key. Completes demo on last question.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    rateLimitOrThrow(userOrIpKey("onboarding-demo-answer", req), 60, 60_000);

    const body = (await req.json()) as {
      demoId?: string;
      questionIndex?: number;
      selectedKey?: string;
    };

    const demoId = body.demoId ?? "";
    const questionIndex = body.questionIndex;
    const selectedKey = (body.selectedKey ?? "").toUpperCase();

    if (!demoId || questionIndex === undefined || questionIndex < 0) {
      return NextResponse.json({ ok: false, error: "پارامتر ناقص" }, { status: 400 });
    }
    if (!KEYS.has(selectedKey)) {
      return NextResponse.json({ ok: false, error: "گزینه نامعتبر" }, { status: 400 });
    }

    const demo = await prisma.onboardingDemo.findUnique({ where: { id: demoId } });
    if (!demo) {
      return NextResponse.json({ ok: false, error: "چالش پیدا نشد" }, { status: 404 });
    }
    if (demo.expiresAt.getTime() < Date.now()) {
      return NextResponse.json({ ok: false, error: "چالش منقضی شده" }, { status: 410 });
    }
    if (demo.status !== "PLAYING") {
      return NextResponse.json({
        ok: true,
        done: true,
        alreadyDone: true,
        correctCount: demo.correctCount,
        total: demo.questionIds.length,
        demoId: demo.id,
      });
    }

    if (questionIndex !== demo.selectedKeys.length) {
      return NextResponse.json(
        { ok: false, error: "ترتیب سؤال اشتباه است" },
        { status: 400 },
      );
    }

    const questionId = demo.questionIds[questionIndex];
    if (!questionId) {
      return NextResponse.json({ ok: false, error: "سؤال پیدا نشد" }, { status: 404 });
    }

    const correctKey = (await resolveCorrectKey(questionId))?.toUpperCase() ?? null;
    const isCorrect = Boolean(correctKey && selectedKey === correctKey);
    const nextKeys = [...demo.selectedKeys, selectedKey];
    const correctCount = demo.correctCount + (isCorrect ? 1 : 0);
    const done = nextKeys.length >= demo.questionIds.length;

    const updated = await prisma.onboardingDemo.update({
      where: { id: demo.id },
      data: {
        selectedKeys: nextKeys,
        correctCount,
        ...(done
          ? { status: "COMPLETED", completedAt: new Date() }
          : {}),
      },
    });

    if (done) {
      await recordProductEvent({
        name: "demo_complete",
        props: {
          demoId: demo.id.slice(0, 80),
          score: correctCount,
          total: demo.questionIds.length,
        },
      });
    }

    return NextResponse.json({
      ok: true,
      isCorrect,
      correctKey,
      correctText: correctKey ? await optionText(questionId, correctKey) : null,
      questionIndex,
      correctCount: updated.correctCount,
      total: demo.questionIds.length,
      done,
      demoId: demo.id,
    });
  } catch (error) {
    return securityErrorResponse(error);
  }
}
