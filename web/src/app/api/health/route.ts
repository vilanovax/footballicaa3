import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/** Liveness + non-secret config. Never expose otpDevCode. */
export async function GET() {
  try {
    const config = await prisma.gameConfig.findUnique({ where: { id: "default" } });
    return NextResponse.json({
      ok: true,
      service: "footballica-web",
      phase: "ship-01",
      database: "connected",
      config: config
        ? {
            secondPlayerDeadlineHours: config.secondPlayerDeadlineHours,
            maxActiveDuelsBase: config.maxActiveDuelsBase,
            rankedBotEnabled: config.rankedBotEnabled,
          }
        : null,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        service: "footballica-web",
        database: "error",
        message: error instanceof Error ? error.message : "unknown",
      },
      { status: 500 },
    );
  }
}
