import type { GameConfig, Prisma, QuestionDifficulty } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getGameConfig } from "@/lib/game-config";

export const CLUB_RULE_PREFIX = "classic-club-v1";
export const CLUB_KHAN_COUNT = 7;

export type ClubKhanDef = {
  khan: number;
  code: string;
  titleFa: string;
  sortOrder: number;
  /** Primary bank difficulty for this khan. */
  difficulty: QuestionDifficulty;
};

/** Fixed Seven Khans ladder — overridable titles via GameConfig.clubBadgeTiers. */
export const DEFAULT_CLUB_KHANS: ClubKhanDef[] = [
  { khan: 1, code: "khan1", titleFa: "خان ۱ · تازه‌وارد", sortOrder: 10, difficulty: "EASY" },
  { khan: 2, code: "khan2", titleFa: "خان ۲ · هوادار", sortOrder: 20, difficulty: "EASY" },
  { khan: 3, code: "khan3", titleFa: "خان ۳ · آشنا", sortOrder: 30, difficulty: "MEDIUM" },
  { khan: 4, code: "khan4", titleFa: "خان ۴ · پیگیر", sortOrder: 40, difficulty: "MEDIUM" },
  { khan: 5, code: "khan5", titleFa: "خان ۵ · کارشناس", sortOrder: 50, difficulty: "HARD" },
  { khan: 6, code: "khan6", titleFa: "خان ۶ · متخصص", sortOrder: 60, difficulty: "HARD" },
  { khan: 7, code: "khan7", titleFa: "خان ۷ · اسطوره", sortOrder: 70, difficulty: "HARD" },
];

/** @deprecated alias — prefer ClubKhanDef */
export type ClubBadgeTier = ClubKhanDef & { minCorrect?: number };

export function clubRuleForKhan(khan: number): string {
  const k = Math.max(1, Math.min(CLUB_KHAN_COUNT, Math.floor(khan)));
  return `${CLUB_RULE_PREFIX}-k${k}`;
}

export function parseClubKhan(ruleVersion: string | null | undefined): number | null {
  if (!ruleVersion) return null;
  const m = ruleVersion.match(/^classic-club-v1-k(\d+)$/);
  if (!m) {
    if (ruleVersion.startsWith("classic-club")) return 1;
    return null;
  }
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n < 1 || n > CLUB_KHAN_COUNT) return null;
  return Math.floor(n);
}

export function isClubRule(ruleVersion: string | null | undefined): boolean {
  return Boolean(ruleVersion?.startsWith("classic-club"));
}

const DIFFICULTY_SET = new Set<QuestionDifficulty>([
  "EASY",
  "MEDIUM",
  "HARD",
  "EXPERT",
  "LEGENDARY",
]);

export function parseDifficultyLevel(raw: unknown): QuestionDifficulty | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toUpperCase() as QuestionDifficulty;
  return DIFFICULTY_SET.has(v) ? v : null;
}

export function difficultyForKhan(
  khan: number,
  tiers?: ClubKhanDef[] | null,
): QuestionDifficulty {
  const list = tiers?.length ? tiers : DEFAULT_CLUB_KHANS;
  const def = list.find((k) => k.khan === khan);
  return def?.difficulty ?? "MEDIUM";
}

/**
 * Parse admin JSON. Accepts [{khan,code,titleFa,difficulty}] or legacy rows.
 * Always returns exactly 7 khans (defaults fill gaps).
 */
export function parseClubKhans(raw: unknown): ClubKhanDef[] {
  const byKhan = new Map<number, Partial<ClubKhanDef>>();
  if (Array.isArray(raw)) {
    for (const row of raw) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      let khan = Number(r.khan);
      if (!Number.isFinite(khan) || khan < 1) {
        continue;
      }
      khan = Math.floor(khan);
      if (khan < 1 || khan > CLUB_KHAN_COUNT) continue;
      const code =
        typeof r.code === "string" && r.code.trim()
          ? r.code.trim().toLowerCase()
          : `khan${khan}`;
      const titleFa =
        typeof r.titleFa === "string" && r.titleFa.trim()
          ? r.titleFa.trim()
          : DEFAULT_CLUB_KHANS[khan - 1]!.titleFa;
      const difficulty = parseDifficultyLevel(r.difficulty) ?? undefined;
      byKhan.set(khan, {
        khan,
        code,
        titleFa,
        difficulty,
        sortOrder: Number.isFinite(Number(r.sortOrder))
          ? Math.floor(Number(r.sortOrder))
          : khan * 10,
      });
    }
    // Legacy array of 7 without khan field — assign 1..n by order
    if (byKhan.size === 0 && raw.length > 0) {
      raw.slice(0, CLUB_KHAN_COUNT).forEach((row, i) => {
        if (!row || typeof row !== "object") return;
        const r = row as Record<string, unknown>;
        const khan = i + 1;
        const code =
          typeof r.code === "string" && r.code.trim()
            ? r.code.trim().toLowerCase()
            : `khan${khan}`;
        const titleFa =
          typeof r.titleFa === "string" && r.titleFa.trim()
            ? r.titleFa.trim()
            : DEFAULT_CLUB_KHANS[i]!.titleFa;
        const difficulty = parseDifficultyLevel(r.difficulty) ?? undefined;
        byKhan.set(khan, { khan, code, titleFa, difficulty, sortOrder: khan * 10 });
      });
    }
  }

  return DEFAULT_CLUB_KHANS.map((def) => {
    const over = byKhan.get(def.khan);
    return {
      ...def,
      code: over?.code ?? def.code,
      titleFa: over?.titleFa ?? def.titleFa,
      difficulty: over?.difficulty ?? def.difficulty,
      sortOrder: over?.sortOrder ?? def.sortOrder,
    };
  });
}

/** @deprecated */
export const parseClubBadgeTiers = parseClubKhans;
export const DEFAULT_CLUB_BADGE_TIERS = DEFAULT_CLUB_KHANS;

export async function clubKhansFromConfig(cfg?: GameConfig | null): Promise<ClubKhanDef[]> {
  const row = cfg ?? (await getGameConfig());
  return parseClubKhans(row.clubBadgeTiers);
}

export const clubBadgeTiersFromConfig = clubKhansFromConfig;

export type ClubProgressView = {
  slug: string;
  titleFa: string;
  titleEn: string | null;
  scope: string;
  questionPool: number;
  correctCount: number;
  attemptCount: number;
  wrongCount: number;
  accuracyPct: number;
  clearedKhans: number;
  currentKhan: number;
  completed: boolean;
  khans: {
    khan: number;
    code: string;
    titleFa: string;
    difficulty: QuestionDifficulty;
    status: "cleared" | "current" | "locked";
  }[];
  badges: {
    code: string;
    titleFa: string;
    khan: number;
    unlocked: boolean;
  }[];
  nextBadge: { code: string; titleFa: string; khan: number } | null;
};

/**
 * List playable club categories with Seven Khans progress.
 */
export async function listClubPath(opts: {
  userId?: string | null;
  market: "IR" | "GLOBAL";
  locale: string;
}): Promise<{
  enabled: boolean;
  minPool: number;
  questionCount: number;
  maxWrongs: number;
  khanCount: number;
  tiers: ClubKhanDef[];
  clubs: ClubProgressView[];
}> {
  const cfg = await getGameConfig();
  const tiers = parseClubKhans(cfg.clubBadgeTiers);
  const minPool = Math.max(1, cfg.clubMinPool || 5);
  const questionCount = Math.max(5, Math.min(30, cfg.clubQuestionCount || 10));
  const maxWrongs = Math.max(1, Math.min(10, cfg.clubMaxWrongs || 3));
  if (cfg.clubPathEnabled === false) {
    return {
      enabled: false,
      minPool,
      questionCount,
      maxWrongs,
      khanCount: CLUB_KHAN_COUNT,
      tiers,
      clubs: [],
    };
  }

  const clubs = await prisma.category.findMany({
    where: {
      isActive: true,
      kind: "CLUB",
      allowedLocales: { has: opts.locale },
      ...(opts.market === "GLOBAL" ? { scope: "GLOBAL" } : {}),
    },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      slug: true,
      titleFa: true,
      titleEn: true,
      scope: true,
    },
  });

  if (!clubs.length) {
    return {
      enabled: true,
      minPool,
      questionCount,
      maxWrongs,
      khanCount: CLUB_KHAN_COUNT,
      tiers,
      clubs: [],
    };
  }

  const clubIds = clubs.map((c) => c.id);
  const poolRows = await prisma.questionCategory.groupBy({
    by: ["categoryId"],
    where: {
      categoryId: { in: clubIds },
      question: {
        isPublished: true,
        template: "CLASSIC_MCQ",
        locale: opts.locale,
      },
    },
    _count: { _all: true },
  });
  const poolByCat = new Map(poolRows.map((r) => [r.categoryId, r._count._all]));

  let progressByCat = new Map<
    string,
    { clearedKhans: number; correctCount: number; attemptCount: number }
  >();
  let badgesByCat = new Map<string, Set<string>>();

  if (opts.userId) {
    const [progress, badges] = await Promise.all([
      prisma.playerClubProgress.findMany({
        where: { userId: opts.userId, categoryId: { in: clubIds } },
        select: {
          categoryId: true,
          clearedKhans: true,
          correctCount: true,
          attemptCount: true,
        },
      }),
      prisma.playerClubBadge.findMany({
        where: { userId: opts.userId, categoryId: { in: clubIds } },
        select: { categoryId: true, tierCode: true },
      }),
    ]);
    progressByCat = new Map(
      progress.map((p) => [
        p.categoryId,
        {
          clearedKhans: p.clearedKhans,
          correctCount: p.correctCount,
          attemptCount: p.attemptCount,
        },
      ]),
    );
    for (const b of badges) {
      const set = badgesByCat.get(b.categoryId) ?? new Set<string>();
      set.add(b.tierCode);
      badgesByCat.set(b.categoryId, set);
    }
  }

  const views: ClubProgressView[] = [];
  for (const club of clubs) {
    const questionPool = poolByCat.get(club.id) ?? 0;
    if (questionPool < minPool) continue;
    const prog = progressByCat.get(club.id);
    const clearedKhans = Math.max(
      0,
      Math.min(CLUB_KHAN_COUNT, prog?.clearedKhans ?? 0),
    );
    const correctCount = prog?.correctCount ?? 0;
    const attemptCount = prog?.attemptCount ?? 0;
    const wrongCount = Math.max(0, attemptCount - correctCount);
    const completed = clearedKhans >= CLUB_KHAN_COUNT;
    const currentKhan = completed ? CLUB_KHAN_COUNT : clearedKhans + 1;
    const unlocked = badgesByCat.get(club.id) ?? new Set<string>();

    const khans = tiers.map((t) => ({
      khan: t.khan,
      code: t.code,
      titleFa: t.titleFa,
      difficulty: t.difficulty,
      status: (t.khan <= clearedKhans
        ? "cleared"
        : t.khan === currentKhan && !completed
          ? "current"
          : "locked") as "cleared" | "current" | "locked",
    }));

    const badges = tiers.map((t) => ({
      code: t.code,
      titleFa: t.titleFa,
      khan: t.khan,
      unlocked: unlocked.has(t.code) || t.khan <= clearedKhans,
    }));

    const next = completed ? null : tiers.find((t) => t.khan === currentKhan) ?? null;

    views.push({
      slug: club.slug,
      titleFa: club.titleFa,
      titleEn: club.titleEn,
      scope: club.scope,
      questionPool,
      correctCount,
      attemptCount,
      wrongCount,
      accuracyPct:
        attemptCount > 0 ? Math.round((correctCount / attemptCount) * 100) : 0,
      clearedKhans,
      currentKhan,
      completed,
      khans,
      badges,
      nextBadge: next
        ? { code: next.code, titleFa: next.titleFa, khan: next.khan }
        : null,
    });
  }

  return {
    enabled: true,
    minPool,
    questionCount,
    maxWrongs,
    khanCount: CLUB_KHAN_COUNT,
    tiers,
    clubs: views,
  };
}

export async function getPlayerClubKhan(opts: {
  userId: string;
  categorySlug: string;
}): Promise<{ categoryId: string; clearedKhans: number; currentKhan: number; completed: boolean } | null> {
  const category = await prisma.category.findFirst({
    where: { slug: opts.categorySlug, kind: "CLUB", isActive: true },
    select: { id: true },
  });
  if (!category) return null;
  const prog = await prisma.playerClubProgress.findUnique({
    where: {
      userId_categoryId: { userId: opts.userId, categoryId: category.id },
    },
    select: { clearedKhans: true },
  });
  const clearedKhans = Math.max(
    0,
    Math.min(CLUB_KHAN_COUNT, prog?.clearedKhans ?? 0),
  );
  const completed = clearedKhans >= CLUB_KHAN_COUNT;
  return {
    categoryId: category.id,
    clearedKhans,
    currentKhan: completed ? CLUB_KHAN_COUNT : clearedKhans + 1,
    completed,
  };
}

export type ClubPathBadgeRef = {
  code: string;
  titleFa: string;
  khan: number;
};

export type ClubPathRunOutcome = {
  slug: string;
  clubTitleFa: string | null;
  khan: number;
  /** This match only */
  correctCount: number;
  attemptCount: number;
  wrongCount: number;
  maxWrongs: number;
  /** Lives remaining after this run (0 if wiped). */
  livesLeft: number;
  clearedKhans: number;
  currentKhan: number;
  completed: boolean;
  /** Finished without exhausting lives */
  clearedThisRun: boolean;
  newlyUnlocked: ClubPathBadgeRef[];
  /** Badge for the khan just played (win or lose tease). */
  prizeBadge: ClubPathBadgeRef | null;
  /** Next prize on the ladder after a clear, or null if path complete. */
  nextBadge: ClubPathBadgeRef | null;
};

function badgeRefForKhan(
  tiers: ClubKhanDef[],
  khan: number,
): ClubPathBadgeRef | null {
  const tier = tiers.find((t) => t.khan === khan);
  if (!tier) return null;
  return { code: tier.code, titleFa: tier.titleFa, khan: tier.khan };
}

function livesLeftFrom(wrongs: number, maxWrongs: number) {
  return Math.max(0, maxWrongs - wrongs);
}

function nextBadgeFor(
  tiers: ClubKhanDef[],
  clearedKhans: number,
  completed: boolean,
): ClubPathBadgeRef | null {
  if (completed) return null;
  const next = tiers.find((t) => t.khan === clearedKhans + 1);
  if (!next) return null;
  return { code: next.code, titleFa: next.titleFa, khan: next.khan };
}

/** Read-only club-path outcome for an already-finished match (idempotent UI). */
export async function clubPathOutcomeSnapshot(opts: {
  userId: string;
  categorySlug: string;
  khan: number;
  correctCount: number;
  attemptCount: number;
  wrongCount: number;
  maxWrongs: number;
}): Promise<ClubPathRunOutcome | null> {
  const category = await prisma.category.findFirst({
    where: { slug: opts.categorySlug, kind: "CLUB" },
    select: { id: true, slug: true, titleFa: true },
  });
  if (!category) return null;

  const attempts = Math.max(0, Math.floor(opts.attemptCount));
  const corrects = Math.max(0, Math.min(attempts, Math.floor(opts.correctCount)));
  const wrongs = Math.max(0, Math.floor(opts.wrongCount));
  const khan = Math.max(1, Math.min(CLUB_KHAN_COUNT, Math.floor(opts.khan)));
  const maxWrongs = Math.max(1, Math.min(10, opts.maxWrongs));
  const clearedThisRun = attempts > 0 && wrongs < maxWrongs;

  const [prog, tiers] = await Promise.all([
    prisma.playerClubProgress.findUnique({
      where: {
        userId_categoryId: { userId: opts.userId, categoryId: category.id },
      },
      select: { clearedKhans: true },
    }),
    clubKhansFromConfig(),
  ]);
  const clearedKhans = Math.max(
    0,
    Math.min(CLUB_KHAN_COUNT, prog?.clearedKhans ?? 0),
  );
  const completed = clearedKhans >= CLUB_KHAN_COUNT;
  const tier = tiers.find((t) => t.khan === khan);
  const newlyUnlocked: ClubPathRunOutcome["newlyUnlocked"] = [];
  if (tier && (clearedThisRun || clearedKhans >= khan)) {
    const badge = await prisma.playerClubBadge.findUnique({
      where: {
        userId_categoryId_tierCode: {
          userId: opts.userId,
          categoryId: category.id,
          tierCode: tier.code,
        },
      },
      select: { id: true },
    });
    if (badge) {
      newlyUnlocked.push({
        code: tier.code,
        titleFa: tier.titleFa,
        khan: tier.khan,
      });
    }
  }

  const clearedOk = clearedThisRun || clearedKhans >= khan;
  return {
    slug: category.slug,
    clubTitleFa: category.titleFa,
    khan,
    correctCount: corrects,
    attemptCount: attempts,
    wrongCount: wrongs,
    maxWrongs,
    livesLeft: livesLeftFrom(wrongs, maxWrongs),
    clearedKhans,
    currentKhan: completed ? CLUB_KHAN_COUNT : clearedKhans + 1,
    completed,
    clearedThisRun: clearedOk,
    newlyUnlocked,
    prizeBadge: badgeRefForKhan(tiers, khan),
    nextBadge: nextBadgeFor(tiers, clearedKhans, completed),
  };
}

/**
 * After a club-path khan run finishes: bump stats; on clear, advance checkpoint + badge.
 */
export async function creditClubPathRun(opts: {
  userId: string;
  categorySlug: string;
  correctCount: number;
  attemptCount: number;
  wrongCount: number;
  khan: number;
  maxWrongs: number;
}): Promise<ClubPathRunOutcome> {
  const category = await prisma.category.findFirst({
    where: { slug: opts.categorySlug, kind: "CLUB", isActive: true },
    select: { id: true, slug: true, titleFa: true },
  });
  if (!category) {
    return {
      slug: opts.categorySlug,
      clubTitleFa: null,
      khan: 1,
      correctCount: 0,
      attemptCount: 0,
      wrongCount: 0,
      maxWrongs: Math.max(1, Math.min(10, opts.maxWrongs)),
      livesLeft: 0,
      clearedKhans: 0,
      currentKhan: 1,
      completed: false,
      clearedThisRun: false,
      newlyUnlocked: [],
      prizeBadge: null,
      nextBadge: null,
    };
  }

  const attempts = Math.max(0, Math.floor(opts.attemptCount));
  const corrects = Math.max(0, Math.min(attempts, Math.floor(opts.correctCount)));
  const wrongs = Math.max(0, Math.floor(opts.wrongCount));
  const khan = Math.max(1, Math.min(CLUB_KHAN_COUNT, Math.floor(opts.khan)));
  const maxWrongs = Math.max(1, Math.min(10, opts.maxWrongs));
  // Clear = finished the run without exhausting lives (wrongs stayed below max).
  const clearedThisRun = attempts > 0 && wrongs < maxWrongs;

  const existing = await prisma.playerClubProgress.findUnique({
    where: {
      userId_categoryId: { userId: opts.userId, categoryId: category.id },
    },
  });
  const prevCleared = existing?.clearedKhans ?? 0;
  // Only advance if this was the next expected khan (no skipping).
  const canAdvance = clearedThisRun && khan === prevCleared + 1;
  const nextCleared = canAdvance
    ? Math.min(CLUB_KHAN_COUNT, prevCleared + 1)
    : Math.max(0, Math.min(CLUB_KHAN_COUNT, prevCleared));

  const prog = await prisma.playerClubProgress.upsert({
    where: {
      userId_categoryId: { userId: opts.userId, categoryId: category.id },
    },
    create: {
      userId: opts.userId,
      categoryId: category.id,
      clearedKhans: nextCleared,
      attemptCount: attempts,
      correctCount: corrects,
    },
    update: {
      attemptCount: { increment: attempts },
      correctCount: { increment: corrects },
      ...(canAdvance ? { clearedKhans: nextCleared } : {}),
    },
  });

  const tiers = await clubKhansFromConfig();
  const newlyUnlocked: ClubPathRunOutcome["newlyUnlocked"] = [];

  if (canAdvance) {
    const tier = tiers.find((t) => t.khan === khan);
    if (tier) {
      try {
        await prisma.playerClubBadge.create({
          data: {
            userId: opts.userId,
            categoryId: category.id,
            tierCode: tier.code,
          },
        });
        newlyUnlocked.push({
          code: tier.code,
          titleFa: tier.titleFa,
          khan: tier.khan,
        });
      } catch (e) {
        if (
          e &&
          typeof e === "object" &&
          "code" in e &&
          (e as { code?: string }).code === "P2002"
        ) {
          // Race: badge already created — still show it on the result screen.
          newlyUnlocked.push({
            code: tier.code,
            titleFa: tier.titleFa,
            khan: tier.khan,
          });
        } else {
          throw e;
        }
      }
    }
  }

  const clearedKhans = prog.clearedKhans;
  const completed = clearedKhans >= CLUB_KHAN_COUNT;
  const clearedOk = clearedThisRun || canAdvance || clearedKhans >= khan;

  return {
    slug: category.slug,
    clubTitleFa: category.titleFa,
    khan,
    correctCount: corrects,
    attemptCount: attempts,
    wrongCount: wrongs,
    maxWrongs,
    livesLeft: livesLeftFrom(wrongs, maxWrongs),
    clearedKhans,
    currentKhan: completed ? CLUB_KHAN_COUNT : clearedKhans + 1,
    completed,
    // UI must reflect a successful clear even if checkpoint was already advanced.
    clearedThisRun: clearedOk,
    newlyUnlocked,
    prizeBadge: badgeRefForKhan(tiers, khan),
    nextBadge: nextBadgeFor(tiers, clearedKhans, completed),
  };
}

export async function listPlayerClubBadges(userId: string) {
  const { badgeKeyForTier } = await import("@/lib/badges");
  const tiers = await clubKhansFromConfig();
  const titleByCode = new Map(tiers.map((t) => [t.code, t.titleFa]));
  const khanByCode = new Map(tiers.map((t) => [t.code, t.khan]));
  const rows = await prisma.playerClubBadge.findMany({
    where: { userId },
    include: {
      category: { select: { slug: true, titleFa: true, kind: true } },
    },
    orderBy: { unlockedAt: "desc" },
    take: 48,
  });
  return rows
    .filter((r) => r.category.kind === "CLUB")
    .map((r) => {
      const khan = khanByCode.get(r.tierCode) ?? null;
      return {
        tierCode: r.tierCode,
        titleFa: titleByCode.get(r.tierCode) ?? r.tierCode,
        khan,
        badgeKey: badgeKeyForTier(r.tierCode, khan),
        clubSlug: r.category.slug,
        clubTitleFa: r.category.titleFa,
        unlockedAt: r.unlockedAt.toISOString(),
      };
    });
}

export type ClubBadgeTiersJson = Prisma.InputJsonValue;
