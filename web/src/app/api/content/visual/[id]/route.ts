import { NextResponse } from "next/server";
import { QuestionTemplate } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { sanitizeKitSvg, stripKitLetters } from "@/lib/content";
import { prisma } from "@/lib/db";

/** Lazy visual asset (SVG) for a published VISUAL_ASSET question. */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const { id } = await ctx.params;
    if (!id) {
      return NextResponse.json({ ok: false, error: "شناسه نامعتبر" }, { status: 400 });
    }

    const row = await prisma.question.findFirst({
      where: {
        id,
        isPublished: true,
        template: QuestionTemplate.VISUAL_ASSET,
      },
      select: { id: true, payload: true },
    });

    if (!row || !row.payload || typeof row.payload !== "object") {
      return NextResponse.json({ ok: false, error: "یافت نشد" }, { status: 404 });
    }

    const raw = row.payload as { svg?: unknown; kind?: unknown };
    const kind = typeof raw.kind === "string" ? raw.kind : "kit";
    const cleaned = typeof raw.svg === "string" ? sanitizeKitSvg(raw.svg) : "";
    const svg = kind === "kit" ? stripKitLetters(cleaned) : cleaned;
    if (!svg) {
      return NextResponse.json({ ok: false, error: "دارایی خالی" }, { status: 404 });
    }

    return NextResponse.json(
      {
        ok: true,
        id: row.id,
        kind,
        svg,
      },
      {
        headers: {
          "Cache-Control": "private, max-age=120",
        },
      },
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
