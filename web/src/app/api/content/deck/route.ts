import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  findPlayableQuestions,
  parseLocale,
  parseMarket,
  pickRandom,
  poolTakeFor,
  primaryCategoryTitle,
} from "@/lib/content";
import { clientIp, takeRateLimit } from "@/lib/rate-limit";

const DEFAULT_COUNT = 10;

/**
 * Playable deck (no match persistence).
 * Auth required to block anonymous bank scrape.
 * Used by Friendly/Ranked/Daily until duel server loop ships.
 */
export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    const limited = takeRateLimit(`deck:${user.id}:${clientIp(req)}`, 30, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ ok: false, error: "درخواست زیاد" }, { status: 429 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      market?: string;
      locale?: string;
      categorySlugs?: string[];
      count?: number;
    };

    const market = parseMarket(body.market);
    const locale = parseLocale(body.locale ?? "fa");
    const count =
      typeof body.count === "number" && body.count > 0 && body.count <= 20
        ? Math.floor(body.count)
        : DEFAULT_COUNT;
    const categorySlugs = Array.isArray(body.categorySlugs)
      ? body.categorySlugs.filter((s) => typeof s === "string")
      : undefined;

    const pool = await findPlayableQuestions({
      market,
      locale,
      categorySlugs,
      take: poolTakeFor(count),
    });

    if (pool.length < count) {
      return NextResponse.json(
        {
          ok: false,
          error: `استخر کافی نیست (${pool.length}/${count})`,
          poolSize: pool.length,
        },
        { status: 400 },
      );
    }

    const picked = pickRandom(pool, count);

    return NextResponse.json({
      ok: true,
      market,
      locale,
      secondsPerQuestion: 15,
      questions: picked.map((q, index) => ({
        index,
        id: q.id,
        key: q.key,
        prompt: q.promptFa,
        category: primaryCategoryTitle(q),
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
