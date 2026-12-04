import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const config = await prisma.gameConfig.findUnique({ where: { id: "default" } });
    return NextResponse.json({
      ok: true,
      service: "footballica-web",
      phase: "prototype-00",
      database: "connected",
      config: config
        ? {
            secondPlayerDeadlineHours: config.secondPlayerDeadlineHours,
            maxActiveDuelsBase: config.maxActiveDuelsBase,
            rankedBotEnabled: config.rankedBotEnabled,
            otpDevCode: config.otpDevCode,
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
