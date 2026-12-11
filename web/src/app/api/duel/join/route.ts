import { NextResponse } from "next/server";
import { MatchKind } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { joinOpenDuel } from "@/lib/duel";

const KINDS = new Set<string>(["FRIENDLY_DUEL", "RANKED_DUEL"]);

/** Matchmake into oldest open WAITING duel (after host finished). */
export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as { kind?: string; rule?: string };
    const kind = (body.kind ?? "FRIENDLY_DUEL") as MatchKind;
    if (!KINDS.has(kind)) {
      return NextResponse.json({ ok: false, error: "نوع دوئل نامعتبر" }, { status: 400 });
    }

    const rule =
      body.rule === "tactical"
        ? "tactical"
        : body.rule === "higher" || body.rule === "higher-duel"
          ? "higher"
          : body.rule === "mystery" || body.rule === "mystery-duel"
            ? "mystery"
            : body.rule === "category-rival" || body.rule === "rival"
              ? "category-rival"
              : "classic";
    const result = await joinOpenDuel({
      guestUserId: user.id,
      guestLevel: user.level,
      kind,
      rule,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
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
