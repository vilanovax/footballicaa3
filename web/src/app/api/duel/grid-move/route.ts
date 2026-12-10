import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { submitGridMove } from "@/lib/grid/hand";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("grid-move", req, user.id), 60, 60_000);
    const body = (await req.json()) as {
      matchId?: string;
      cellIndex?: number;
      name?: string;
    };
    const result = await submitGridMove({
      matchId: body.matchId ?? "",
      userId: user.id,
      cellIndex: body.cellIndex ?? -1,
      rawName: body.name ?? "",
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) < 500
    ) {
      return securityErrorResponse(error);
    }
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status: number }).status)
        : 500;
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: Number.isFinite(status) ? status : 500 },
    );
  }
}
