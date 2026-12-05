import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { clientIp, takeRateLimit } from "@/lib/rate-limit";

const KEYS = new Set(["A", "B", "C", "D"]);

/**
 * Server-side grade for a single published question (no match write).
 * Auth required — prevents anonymous answer oracle.
 * Used by Friendly/Ranked/Daily arena until duel persistence is complete.
 */
export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const limited = takeRateLimit(`grade:${user.id}:${clientIp(req)}`, 120, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ ok: false, error: "درخواست زیاد" }, { status: 429 });
    }

    const body = (await req.json()) as {
      questionId?: string;
      selectedKey?: string;
    };
    const questionId = body.questionId ?? "";
    const selectedKey = (body.selectedKey ?? "").toUpperCase();
    const timedOut = selectedKey === "TIMEOUT";

    if (!questionId) {
      return NextResponse.json({ ok: false, error: "questionId لازم است" }, { status: 400 });
    }
    if (!timedOut && !KEYS.has(selectedKey)) {
      return NextResponse.json({ ok: false, error: "گزینه نامعتبر" }, { status: 400 });
    }

    const question = await prisma.question.findFirst({
      where: { id: questionId, isPublished: true },
      select: { correctKey: true },
    });
    if (!question) {
      return NextResponse.json({ ok: false, error: "سؤال پیدا نشد" }, { status: 404 });
    }

    const isCorrect = !timedOut && selectedKey === question.correctKey;
    return NextResponse.json({
      ok: true,
      isCorrect,
      correctKey: question.correctKey,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
