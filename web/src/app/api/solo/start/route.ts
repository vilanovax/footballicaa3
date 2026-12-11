import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  findPlayableQuestions,
  parseLocale,
  parseMarket,
  pickRandom,
  poolTakeFor,
  toClientQuestion,
} from "@/lib/content";
import {
  parseDifficulty,
  parseSoloMode,
  secondsForDifficulty,
  SOLO_MODE_META,
} from "@/lib/modes";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";
import { getSessionUser } from "@/lib/auth";
import { getGameConfig } from "@/lib/game-config";
import { VISION_MODE_META, type VisionMode } from "@/lib/vision";

/**
 * Start Solo content / vision mode.
 * Body: {
 *   mode?: classic|…|speed|survival|streak|marathon|penalty|practice,
 *   market?, locale?,
 *   categorySlugs?: string[],
 *   difficulty?: EASY|MEDIUM|HARD|...
 * }
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("solo-start", req, user.id), 12, 60_000);

    const body = (await req.json().catch(() => ({}))) as {
      mode?: string;
      market?: string;
      locale?: string;
      categorySlugs?: string[];
      difficulty?: string;
    };

    const mode = parseSoloMode(body.mode);
    const gameConfig = await getGameConfig();
    const disabled = Array.isArray(gameConfig.disabledSoloModes)
      ? gameConfig.disabledSoloModes.map((m) => String(m).toLowerCase())
      : [];
    if (mode === "higher" && gameConfig.higherLowerEnabled === false) {
      return NextResponse.json(
        { ok: false, error: "مود بیشتر یا کمتر الان خاموش است" },
        { status: 403 },
      );
    }
    if (disabled.includes(mode)) {
      return NextResponse.json(
        { ok: false, error: "این مود الان غیرفعال است" },
        { status: 403 },
      );
    }
    const meta = SOLO_MODE_META[mode];
    const vision = VISION_MODE_META[mode as VisionMode];
    const market = parseMarket(body.market);
    const locale = parseLocale(body.locale ?? "fa");
    const difficulty = parseDifficulty(body.difficulty);
    const categorySlugs = Array.isArray(body.categorySlugs)
      ? body.categorySlugs.filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim())
      : undefined;

    // Category filter only for classic (career/higher/visual have smaller banks).
    const slugs = mode === "classic" ? categorySlugs : undefined;

    const pool = await findPlayableQuestions({
      market,
      locale,
      categorySlugs: slugs?.length ? slugs : undefined,
      difficulty,
      template: meta.template,
      visualKind:
        mode === "kit"
          ? "kit"
          : mode === "logo"
            ? "logo"
            : mode === "silhouette"
              ? "silhouette"
              : mode === "stadium"
                ? "stadium"
                : undefined,
      take: poolTakeFor(meta.questionCount),
    });

    const filteredClassic = mode === "classic" && Boolean(slugs?.length || difficulty);
    const minNeeded = filteredClassic ? 5 : Math.min(meta.minPool, meta.questionCount);
    if (pool.length < minNeeded) {
      return NextResponse.json(
        {
          ok: false,
          error: `استخر سؤال کافی نیست (${pool.length}/${minNeeded}) برای ${meta.titleFa}`,
          poolSize: pool.length,
          mode,
          template: meta.template,
          difficulty: difficulty ?? null,
          categorySlugs: slugs ?? [],
        },
        { status: 400 },
      );
    }

    const targetCount = filteredClassic
      ? Math.min(meta.questionCount, Math.max(5, pool.length))
      : meta.questionCount;
    const count = Math.min(targetCount, pool.length);
    const shuffled = pickRandom(pool, count);
    const secondsPerQuestion =
      mode === "higher"
        ? 0
        : vision
          ? vision.defaultSeconds
          : secondsForDifficulty(difficulty, meta.defaultSeconds);

    const match = await prisma.match.create({
      data: {
        kind: "SOLO",
        status: "PLAYING",
        ruleVersion: meta.ruleVersion,
        questionCount: count,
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
      mode,
      ruleVersion: meta.ruleVersion,
      market,
      locale,
      difficulty: difficulty ?? null,
      categorySlugs: slugs ?? [],
      questionCount: count,
      secondsPerQuestion,
      timerMode: vision?.timerMode ?? "question",
      sessionSeconds: vision?.sessionSeconds ?? null,
      lives: vision?.lives ?? null,
      questions: shuffled.map((q, index) =>
        toClientQuestion(q, index, { includeSvg: index === 0 }),
      ),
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
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
