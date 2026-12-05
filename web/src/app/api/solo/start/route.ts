import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  findPlayableQuestions,
  parseLocale,
  parseMarket,
  pickRandom,
  poolTakeFor,
  primaryCategoryTitle,
} from "@/lib/content";

const Q_COUNT = 10;

/**
 * Start Classic Solo from online bank.
 * Body: { market?: "IR"|"GLOBAL", locale?: "fa", categorySlugs?: string[] }
 * Returns questions WITHOUT correctKey.
 */
export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      market?: string;
      locale?: string;
      categorySlugs?: string[];
    };

    const market = parseMarket(body.market);
    const locale = parseLocale(body.locale ?? "fa");
    const categorySlugs = Array.isArray(body.categorySlugs)
      ? body.categorySlugs.filter((s) => typeof s === "string")
      : undefined;

    const pool = await findPlayableQuestions({
      market,
      locale,
      categorySlugs,
      take: poolTakeFor(Q_COUNT),
    });

    if (pool.length < Q_COUNT) {
      return NextResponse.json(
        {
          ok: false,
          error: `استخر سؤال کافی نیست (${pool.length}/${Q_COUNT}) برای market=${market} locale=${locale}`,
          poolSize: pool.length,
        },
        { status: 400 },
      );
    }

    const shuffled = pickRandom(pool, Q_COUNT);

    const match = await prisma.match.create({
      data: {
        kind: "SOLO",
        status: "PLAYING",
        questionCount: Q_COUNT,
        players: {
          create: {
            userId: user.id,
            seat: 0,
            isBot: false,
          },
        },
        turns: {
          create: shuffled.map((q, index) => ({
            seat: 0,
            questionIndex: index,
            questionId: q.id,
          })),
        },
      },
    });

    return NextResponse.json({
      ok: true,
      matchId: match.id,
      market,
      locale,
      questionCount: Q_COUNT,
      secondsPerQuestion: 15,
      questions: shuffled.map((q, index) => ({
        index,
        id: q.id,
        key: q.key,
        prompt: q.promptFa,
        category: primaryCategoryTitle(q),
        categories: q.categories.map((c) => ({
          slug: c.category.slug,
          titleFa: c.category.titleFa,
          scope: c.category.scope,
        })),
        options: [
          { key: "A", text: q.optionA },
          { key: "B", text: q.optionB },
          { key: "C", text: q.optionC },
          { key: "D", text: q.optionD },
        ],
      })),
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
