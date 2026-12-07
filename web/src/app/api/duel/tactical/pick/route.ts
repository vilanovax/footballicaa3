import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { pickTacticalCategory } from "@/lib/duel";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/** Lock one of the three offered categories and receive that round's questions. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("duel-tactical-pick", req, user.id), 30, 60_000);

    const body = (await req.json()) as { matchId?: string; categoryId?: string };
    const matchId = body.matchId ?? "";
    const categoryId = body.categoryId ?? "";
    if (!matchId || !categoryId) {
      return NextResponse.json({ ok: false, error: "پارامتر ناقص" }, { status: 400 });
    }

    const result = await pickTacticalCategory({
      matchId,
      userId: user.id,
      categoryId,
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
