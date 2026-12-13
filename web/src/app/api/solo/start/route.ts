import { NextResponse } from "next/server";
import type { QuestionDifficulty } from "@prisma/client";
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
  clubKhansFromConfig,
  clubRuleForKhan,
  difficultyForKhan,
  getPlayerClubKhan,
} from "@/lib/club-path";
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
 *   difficulty?: EASY|MEDIUM|HARD|...  (ignored for Club Path — khan decides)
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
    let difficulty = parseDifficulty(body.difficulty);
    const categorySlugs = Array.isArray(body.categorySlugs)
      ? body.categorySlugs.filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim())
      : undefined;

    // Category filter only for classic (career/higher/visual have smaller banks).
    const slugs = mode === "classic" ? categorySlugs : undefined;
    const primarySlug = slugs?.length === 1 ? slugs[0]! : null;

    let clubPath = false;
    let clubKhan = 1;
    let clubCompleted = false;
    let clubTitleFa: string | null = null;
    let clubBadge: { code: string; titleFa: string; khan: number } | null = null;
    if (mode === "classic" && primarySlug) {
      const cat = await prisma.category.findUnique({
        where: { slug: primarySlug },
        select: { kind: true, isActive: true, titleFa: true },
      });
      if (cat?.kind === "CLUB" && cat.isActive) {
        if (gameConfig.clubPathEnabled === false) {
          return NextResponse.json(
            { ok: false, error: "مسیر باشگاه الان خاموش است" },
            { status: 403 },
          );
        }
        const progress = await getPlayerClubKhan({
          userId: user.id,
          categorySlug: primarySlug,
        });
        if (!progress) {
          return NextResponse.json(
            { ok: false, error: "باشگاه پیدا نشد" },
            { status: 404 },
          );
        }
        if (progress.completed) {
          return NextResponse.json(
            {
              ok: false,
              error: "هر ۷ خان این باشگاه را رد کرده‌ای",
              clubCompleted: true,
              clearedKhans: progress.clearedKhans,
            },
            { status: 400 },
          );
        }
        clubPath = true;
        clubTitleFa = cat.titleFa;
        clubKhan = progress.currentKhan;
        clubCompleted = false;
        const khanTiers = await clubKhansFromConfig(gameConfig);
        difficulty = difficultyForKhan(clubKhan, khanTiers);
        const tier = khanTiers.find((t) => t.khan === clubKhan);
        if (tier) {
          clubBadge = {
            code: tier.code,
            titleFa: tier.titleFa,
            khan: tier.khan,
          };
        }
      }
    }

    const clubQuestionCount = Math.max(
      5,
      Math.min(30, gameConfig.clubQuestionCount || meta.questionCount),
    );
    const clubMaxWrongs = Math.max(1, Math.min(10, gameConfig.clubMaxWrongs || 3));
    const desiredCount = clubPath ? clubQuestionCount : meta.questionCount;

    async function loadPool(diff: QuestionDifficulty | undefined) {
      return findPlayableQuestions({
        market,
        locale,
        categorySlugs: slugs?.length ? slugs : undefined,
        difficulty: diff,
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
        take: poolTakeFor(desiredCount),
      });
    }

    let pool = await loadPool(difficulty);
    // Club Path: if preferred difficulty is thin, fall back to full club bank.
    if (clubPath && pool.length < Math.min(desiredCount, 5)) {
      pool = await loadPool(undefined);
    }

    const filteredClassic =
      mode === "classic" && Boolean(slugs?.length || (!clubPath && difficulty));
    const minNeeded = clubPath
      ? Math.max(5, Math.min(desiredCount, gameConfig.clubMinPool || 5))
      : filteredClassic
        ? 5
        : Math.min(meta.minPool, meta.questionCount);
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
          clubKhan: clubPath ? clubKhan : null,
        },
        { status: 400 },
      );
    }

    const targetCount = clubPath
      ? Math.min(desiredCount, Math.max(minNeeded, pool.length))
      : filteredClassic
        ? Math.min(meta.questionCount, Math.max(5, pool.length))
        : meta.questionCount;
    const count = Math.min(targetCount, pool.length);
    const shuffled = pickRandom(pool, count);
    // Club Path keeps a flat classic timer so kickoff copy (۱۵ث) matches play.
    // Difficulty still filters the question pool; only the clock stays stable.
    const secondsPerQuestion =
      mode === "higher"
        ? 0
        : vision
          ? vision.defaultSeconds
          : clubPath
            ? meta.defaultSeconds
            : secondsForDifficulty(difficulty, meta.defaultSeconds);

    const ruleVersion = clubPath ? clubRuleForKhan(clubKhan) : meta.ruleVersion;

    const match = await prisma.match.create({
      data: {
        kind: "SOLO",
        status: "PLAYING",
        ruleVersion,
        questionCount: count,
        categorySlug: primarySlug,
        difficultyFilter: difficulty ?? null,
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

    const inventory = await prisma.user.findUnique({
      where: { id: user.id },
      select: { cardSkip: true, cardEliminate: true, cardExtraLife: true, coin: true },
    });

    return NextResponse.json({
      ok: true,
      matchId: match.id,
      mode,
      ruleVersion,
      clubPath,
      clubKhan: clubPath ? clubKhan : null,
      clubTitleFa: clubPath ? clubTitleFa : null,
      clubBadge: clubPath ? clubBadge : null,
      clubCompleted,
      market,
      locale,
      difficulty: difficulty ?? null,
      categorySlugs: slugs ?? [],
      categorySlug: primarySlug,
      questionCount: count,
      secondsPerQuestion,
      timerMode: vision?.timerMode ?? "question",
      sessionSeconds: vision?.sessionSeconds ?? null,
      lives: clubPath ? clubMaxWrongs : (vision?.lives ?? null),
      maxWrongs: clubPath ? clubMaxWrongs : null,
      lifelines: {
        skip: inventory?.cardSkip ?? 0,
        eliminate: inventory?.cardEliminate ?? 0,
        extraLife: inventory?.cardExtraLife ?? 0,
      },
      coin: inventory?.coin ?? 0,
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
