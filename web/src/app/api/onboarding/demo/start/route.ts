import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  DEMO_TTL_MS,
  pickDemoQuestions,
  toDemoClientQuestions,
} from "@/lib/onboarding";
import { recordProductEvent } from "@/lib/product-events";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/**
 * Start anonymous 3-question demo (no session required).
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    rateLimitOrThrow(userOrIpKey("onboarding-demo-start", req), 12, 60_000);

    const questions = await pickDemoQuestions();
    const expiresAt = new Date(Date.now() + DEMO_TTL_MS);

    const demo = await prisma.onboardingDemo.create({
      data: {
        questionIds: questions.map((q) => q.id),
        selectedKeys: [],
        correctCount: 0,
        status: "PLAYING",
        expiresAt,
      },
    });

    await recordProductEvent({
      name: "demo_start",
      props: { demoId: demo.id.slice(0, 80), source: "welcome" },
    });

    return NextResponse.json({
      ok: true,
      demoId: demo.id,
      total: questions.length,
      expiresAt: expiresAt.toISOString(),
      questions: toDemoClientQuestions(questions),
    });
  } catch (error) {
    return securityErrorResponse(error);
  }
}
