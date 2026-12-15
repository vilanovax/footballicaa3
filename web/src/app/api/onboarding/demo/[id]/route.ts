import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { WELCOME_REWARD } from "@/lib/onboarding";
import { clientIp, takeRateLimit } from "@/lib/rate-limit";

/**
 * Read demo result (for result page / login bridge).
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const limited = takeRateLimit(`onboarding-demo-get:${clientIp(req)}`, 40, 60_000);
  if (!limited.ok) {
    return NextResponse.json({ ok: false, error: "درخواست زیاد" }, { status: 429 });
  }

  const { id } = await ctx.params;
  const demo = await prisma.onboardingDemo.findUnique({ where: { id } });
  if (!demo) {
    return NextResponse.json({ ok: false, error: "چالش پیدا نشد" }, { status: 404 });
  }

  if (demo.status === "PLAYING") {
    return NextResponse.json({
      ok: true,
      status: demo.status,
      answered: demo.selectedKeys.length,
      total: demo.questionIds.length,
      correctCount: demo.correctCount,
    });
  }

  return NextResponse.json({
    ok: true,
    status: demo.status,
    demoId: demo.id,
    correctCount: demo.correctCount,
    total: demo.questionIds.length,
    completedAt: demo.completedAt?.toISOString() ?? null,
    expired: demo.expiresAt.getTime() < Date.now(),
    welcomeReward: WELCOME_REWARD,
  });
}
