import { NextResponse } from "next/server";
import { MatchKind } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { createCategoryRivalDuel, createDuelInvite, createTacticalDuel } from "@/lib/duel";
import { createMysteryDuel } from "@/lib/mystery/duel";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

const KINDS = new Set<string>(["FRIENDLY_DUEL", "RANKED_DUEL"]);

/** Start Classic Friendly/Ranked as first player (full attempt → then waiting). */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("duel-create", req, user.id), 10, 60_000);

    const body = (await req.json().catch(() => ({}))) as {
      kind?: string;
      market?: string;
      locale?: string;
      private?: boolean;
      isPrivate?: boolean;
      rule?: string;
      mode?: string;
    };

    const tactical = body.rule === "tactical" || body.mode === "tactical";
    const higher =
      body.rule === "higher" ||
      body.mode === "higher" ||
      body.mode === "higher-duel" ||
      body.rule === "higher-duel";
    const mystery =
      body.rule === "mystery" ||
      body.mode === "mystery" ||
      body.mode === "mystery-duel" ||
      body.rule === "mystery-duel";
    const categoryRival =
      body.rule === "category-rival" ||
      body.mode === "category-rival" ||
      body.rule === "rival" ||
      body.mode === "rival";
    const kind = (body.kind ?? "FRIENDLY_DUEL") as MatchKind;
    if (mystery) {
      if (kind !== "FRIENDLY_DUEL" && kind !== "RANKED_DUEL") {
        return NextResponse.json(
          { ok: false, error: "نوع دوئل من کی هستم؟ نامعتبر است" },
          { status: 400 },
        );
      }
      if (kind === "RANKED_DUEL" && (body.isPrivate === true || body.private === true)) {
        return NextResponse.json(
          { ok: false, error: "رتبه‌ای خصوصی نیست — دوستانه را انتخاب کن" },
          { status: 400 },
        );
      }
      const created = await createMysteryDuel({
        hostUserId: user.id,
        hostLevel: user.level,
        kind,
        isPrivate: body.isPrivate === true || body.private === true,
      });
      return NextResponse.json({
        ok: true,
        matchId: created.match.id,
        kind: created.match.kind,
        status: created.match.status,
        ruleVersion: created.ruleVersion,
        questionCount: created.questionCount,
        deadlineAt: created.match.deadlineAt,
        deadlineHours: created.deadlineHours,
        seat: created.seat,
        inviteCode: created.inviteCode,
        isPrivate: created.isPrivate,
        handId: created.handId,
        secondsPerQuestion: 0,
        questions: [],
      });
    }
    if (categoryRival) {
      if (kind !== "FRIENDLY_DUEL") {
        return NextResponse.json(
          { ok: false, error: "دربی دسته فعلاً فقط دوستانه است" },
          { status: 400 },
        );
      }
      const created = await createCategoryRivalDuel({
        hostUserId: user.id,
        hostLevel: user.level,
        market: body.market as "IR" | "GLOBAL" | undefined,
        locale: body.locale,
        isPrivate: body.isPrivate === true || body.private === true,
      });
      return NextResponse.json({ ok: true, ...created });
    }
    if (tactical) {
      if (kind !== "FRIENDLY_DUEL" && kind !== "RANKED_DUEL") {
        return NextResponse.json({ ok: false, error: "نوع تاکتیک نامعتبر" }, { status: 400 });
      }
      if (kind === "RANKED_DUEL" && (body.isPrivate === true || body.private === true)) {
        return NextResponse.json(
          { ok: false, error: "تاکتیک رتبه‌ای خصوصی نیست" },
          { status: 400 },
        );
      }
      const created = await createTacticalDuel({
        hostUserId: user.id,
        hostLevel: user.level,
        market: body.market as "IR" | "GLOBAL" | undefined,
        locale: body.locale,
        isPrivate: body.isPrivate === true || body.private === true,
        kind,
      });
      return NextResponse.json({ ok: true, ...created });
    }
    if (!KINDS.has(kind)) {
      return NextResponse.json({ ok: false, error: "نوع دوئل نامعتبر" }, { status: 400 });
    }

    const created = await createDuelInvite({
      hostUserId: user.id,
      hostLevel: user.level,
      kind,
      market: body.market as "IR" | "GLOBAL" | undefined,
      locale: body.locale,
      isPrivate: body.isPrivate === true || body.private === true,
      rule: higher ? "higher" : "classic",
    });

    return NextResponse.json({
      ok: true,
      matchId: created.match.id,
      kind: created.match.kind,
      status: created.match.status,
      ruleVersion: created.ruleVersion,
      questionCount: created.questionCount,
      deadlineAt: created.match.deadlineAt,
      deadlineHours: created.deadlineHours,
      market: created.market,
      locale: created.locale,
      seat: created.seat,
      inviteCode: created.inviteCode,
      isPrivate: created.isPrivate,
      secondsPerQuestion: created.secondsPerQuestion,
      questions: created.questions,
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
