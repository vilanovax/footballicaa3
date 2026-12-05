import { NextResponse } from "next/server";
import { MatchKind, MatchStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";

const KINDS = new Set<string>(Object.values(MatchKind));
const STATUSES = new Set<string>(Object.values(MatchStatus));

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const take = Math.min(100, Math.max(1, Number(url.searchParams.get("take") ?? "30")));
    const skip = Math.max(0, Number(url.searchParams.get("skip") ?? "0"));
    const kind = url.searchParams.get("kind") ?? "";
    const status = url.searchParams.get("status") ?? "";
    const bot = url.searchParams.get("bot") ?? "";
    const q = (url.searchParams.get("q") ?? "").trim();
    const id = (url.searchParams.get("id") ?? "").trim();

    if (id) {
      const match = await prisma.match.findUnique({
        where: { id },
        include: {
          players: {
            orderBy: { seat: "asc" },
            include: {
              user: {
                select: {
                  id: true,
                  phone: true,
                  displayName: true,
                  level: true,
                  ratingClassic: true,
                },
              },
              botPersona: {
                select: {
                  id: true,
                  slug: true,
                  displayName: true,
                  avatarKey: true,
                  tier: true,
                },
              },
            },
          },
          turns: {
            orderBy: [{ seat: "asc" }, { questionIndex: "asc" }],
            select: {
              seat: true,
              questionIndex: true,
              questionId: true,
              selectedKey: true,
              isCorrect: true,
              timeMs: true,
              answeredAt: true,
            },
          },
        },
      });
      if (!match) {
        return NextResponse.json({ ok: false, error: "مچ پیدا نشد" }, { status: 404 });
      }
      const questionIds = [...new Set(match.turns.map((t) => t.questionId))];
      const questions = await prisma.question.findMany({
        where: { id: { in: questionIds } },
        select: { id: true, key: true, promptFa: true, correctKey: true },
      });
      const qMap = new Map(questions.map((qq) => [qq.id, qq]));
      return NextResponse.json({
        ok: true,
        match: {
          id: match.id,
          kind: match.kind,
          status: match.status,
          isBotMatch: match.isBotMatch,
          questionCount: match.questionCount,
          deadlineAt: match.deadlineAt,
          createdAt: match.createdAt,
          updatedAt: match.updatedAt,
          players: match.players.map((p) => ({
            seat: p.seat,
            isBot: p.isBot,
            botTier: p.botTier,
            score: p.score,
            finished: p.finished,
            ratingBefore: p.ratingBefore,
            ratingDelta: p.ratingDelta,
            user: p.user,
            botPersona: p.botPersona,
          })),
          turns: match.turns.map((t) => ({
            ...t,
            question: qMap.get(t.questionId) ?? null,
          })),
        },
      });
    }

    const where: Prisma.MatchWhereInput = {};
    if (kind && KINDS.has(kind)) where.kind = kind as MatchKind;
    if (status && STATUSES.has(status)) where.status = status as MatchStatus;
    if (bot === "1" || bot === "true") where.isBotMatch = true;
    if (bot === "0" || bot === "false") where.isBotMatch = false;
    if (q) {
      where.OR = [
        { id: { contains: q } },
        {
          players: {
            some: {
              OR: [
                { user: { displayName: { contains: q, mode: "insensitive" } } },
                { user: { phone: { contains: q } } },
                { botPersona: { displayName: { contains: q, mode: "insensitive" } } },
                { botPersona: { slug: { contains: q, mode: "insensitive" } } },
              ],
            },
          },
        },
      ];
    }

    const [total, botMatches, rows] = await Promise.all([
      prisma.match.count({ where }),
      prisma.match.count({ where: { ...where, isBotMatch: true } }),
      prisma.match.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip,
        take,
        include: {
          players: {
            orderBy: { seat: "asc" },
            include: {
              user: { select: { id: true, displayName: true, phone: true } },
              botPersona: {
                select: { id: true, displayName: true, avatarKey: true, slug: true },
              },
            },
          },
        },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      total,
      botMatches,
      matches: rows.map((m) => ({
        id: m.id,
        kind: m.kind,
        status: m.status,
        isBotMatch: m.isBotMatch,
        questionCount: m.questionCount,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
        players: m.players.map((p) => ({
          seat: p.seat,
          isBot: p.isBot,
          botTier: p.botTier,
          score: p.score,
          finished: p.finished,
          displayName:
            p.user?.displayName ??
            p.botPersona?.displayName ??
            (p.isBot ? "بات" : "—"),
          phone: p.user?.phone ?? null,
          botPersonaId: p.botPersona?.id ?? null,
          avatarKey: p.botPersona?.avatarKey ?? null,
        })),
      })),
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
