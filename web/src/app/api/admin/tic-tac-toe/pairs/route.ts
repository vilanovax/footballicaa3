import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import {
  PAIR_MIN_ANSWERS,
  compileAnswerList,
  findPairByClubs,
  orderedClubIds,
  parseAnswerLines,
} from "@/lib/grid/pairs";

const includePair = {
  clubLow: { select: { id: true, titleFa: true, key: true } },
  clubHigh: { select: { id: true, titleFa: true, key: true } },
  answers: { orderBy: { canonical: "asc" as const } },
};

function mapPair(pair: {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  clubLow: { id: string; titleFa: string; key: string };
  clubHigh: { id: string; titleFa: string; key: string };
  answers: { canonical: string; aliases: string[] }[];
}) {
  return {
    id: pair.id,
    clubA: pair.clubLow,
    clubB: pair.clubHigh,
    answerCount: pair.answers.length,
    ready: pair.answers.length >= PAIR_MIN_ANSWERS,
    answers: pair.answers.map((a) => ({
      canonical: a.canonical,
      aliases: a.aliases,
    })),
    createdAt: pair.createdAt,
    updatedAt: pair.updatedAt,
  };
}

async function writeAnswers(
  pairId: string,
  answers: { canonical: string; normalized: string; aliases: string[]; lookupKeys: string[] }[],
) {
  await prisma.ticTacToePairAnswer.deleteMany({ where: { pairId } });
  if (!answers.length) return;
  await prisma.ticTacToePairAnswer.createMany({
    data: answers.map((a) => ({
      pairId,
      canonical: a.canonical,
      normalized: a.normalized,
      aliases: a.aliases,
      lookupKeys: a.lookupKeys,
    })),
  });
}

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (id) {
      const pair = await prisma.ticTacToePair.findUnique({ where: { id }, include: includePair });
      if (!pair) {
        return NextResponse.json({ ok: false, error: "جفت پیدا نشد" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, pair: mapPair(pair) });
    }

    const clubAId = url.searchParams.get("clubAId");
    const clubBId = url.searchParams.get("clubBId");
    if (clubAId && clubBId) {
      const pair = await findPairByClubs(clubAId, clubBId);
      return NextResponse.json({
        ok: true,
        pair: pair ? mapPair(pair) : null,
        minAnswers: PAIR_MIN_ANSWERS,
      });
    }

    const q = (url.searchParams.get("q") ?? "").trim();
    const pairs = await prisma.ticTacToePair.findMany({
      where: q
        ? {
            OR: [
              { clubLow: { titleFa: { contains: q, mode: "insensitive" } } },
              { clubHigh: { titleFa: { contains: q, mode: "insensitive" } } },
              { answers: { some: { canonical: { contains: q, mode: "insensitive" } } } },
            ],
          }
        : undefined,
      orderBy: { updatedAt: "desc" },
      take: 80,
      include: includePair,
    });
    return NextResponse.json({
      ok: true,
      pairs: pairs.map(mapPair),
      minAnswers: PAIR_MIN_ANSWERS,
    });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      clubAId?: string;
      clubBId?: string;
      answersText?: string;
      answers?: { canonical: string; aliases: string[] }[];
    };
    const clubAId = body.clubAId ?? "";
    const clubBId = body.clubBId ?? "";
    if (!clubAId || !clubBId) {
      return NextResponse.json({ ok: false, error: "دو باشگاه لازم است" }, { status: 400 });
    }
    if (clubAId === clubBId) {
      return NextResponse.json({ ok: false, error: "دو باشگاه باید متفاوت باشند" }, { status: 400 });
    }
    const clubs = await prisma.ticTacToeClub.findMany({
      where: { id: { in: [clubAId, clubBId] } },
      select: { id: true },
    });
    if (clubs.length !== 2) {
      return NextResponse.json({ ok: false, error: "باشگاه پیدا نشد" }, { status: 400 });
    }

    const drafts =
      typeof body.answersText === "string"
        ? parseAnswerLines(body.answersText)
        : Array.isArray(body.answers)
          ? body.answers
          : [];
    const compiled = compileAnswerList(drafts);
    if (!compiled.ok) {
      return NextResponse.json({ ok: false, error: compiled.error }, { status: 400 });
    }

    const [clubLowId, clubHighId] = orderedClubIds(clubAId, clubBId);
    const existing = await prisma.ticTacToePair.findUnique({
      where: { clubLowId_clubHighId: { clubLowId, clubHighId } },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { ok: false, error: "این جفت از قبل هست — همان را ویرایش کن" },
        { status: 409 },
      );
    }

    const pair = await prisma.ticTacToePair.create({
      data: { clubLowId, clubHighId },
    });
    await writeAnswers(pair.id, compiled.answers);
    const full = await prisma.ticTacToePair.findUnique({
      where: { id: pair.id },
      include: includePair,
    });
    return NextResponse.json({ ok: true, pair: full ? mapPair(full) : null });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      id?: string;
      answersText?: string;
      answers?: { canonical: string; aliases: string[] }[];
    };
    if (!body.id) {
      return NextResponse.json({ ok: false, error: "شناسه جفت لازم است" }, { status: 400 });
    }
    const existing = await prisma.ticTacToePair.findUnique({ where: { id: body.id } });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "جفت پیدا نشد" }, { status: 404 });
    }
    const drafts =
      typeof body.answersText === "string"
        ? parseAnswerLines(body.answersText)
        : Array.isArray(body.answers)
          ? body.answers
          : [];
    const compiled = compileAnswerList(drafts);
    if (!compiled.ok) {
      return NextResponse.json({ ok: false, error: compiled.error }, { status: 400 });
    }
    await writeAnswers(existing.id, compiled.answers);
    await prisma.ticTacToePair.update({
      where: { id: existing.id },
      data: { updatedAt: new Date() },
    });
    const full = await prisma.ticTacToePair.findUnique({
      where: { id: existing.id },
      include: includePair,
    });
    return NextResponse.json({
      ok: true,
      pair: full ? mapPair(full) : null,
      warning:
        compiled.answers.length < PAIR_MIN_ANSWERS
          ? `برای استفاده در جدول حداقل ${PAIR_MIN_ANSWERS} نام لازم است`
          : null,
    });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdmin();
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!id) return NextResponse.json({ ok: false, error: "شناسه لازم است" }, { status: 400 });
    await prisma.ticTacToePair.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const mapped = adminErrorResponse(error);
    return NextResponse.json(mapped.body, { status: mapped.status });
  }
}
