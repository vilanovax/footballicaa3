import { Prisma, QuestionTemplate } from "@prisma/client";
import { prisma } from "@/lib/db";
import { faNum } from "@/lib/fa-num";
import { getGameConfig, invalidateGameConfigCache } from "@/lib/game-config";
import { SOLO_MODE_META, type SoloContentMode } from "@/lib/modes";
import {
  CONTENT_IMPORT_VERSION,
  type ContentImportPayload,
  type ContentImportQuestion,
} from "@/lib/content-import";

export type VisualKind = "kit" | "logo" | "silhouette" | "stadium";

/** Content-backed packs (vision timed shares classic bank). */
export type ContentPackId =
  | "classic"
  | "career"
  | "higher"
  | "missing"
  | "kit"
  | "logo"
  | "silhouette"
  | "stadium";

export type ContentPackDef = {
  id: ContentPackId;
  titleFa: string;
  template: QuestionTemplate;
  visualKind?: VisualKind;
  /** Solo mode id used for enable/disable */
  soloMode: SoloContentMode;
  note?: string;
};

export const CONTENT_PACKS: ContentPackDef[] = [
  {
    id: "classic",
    titleFa: "کلاسیک",
    template: "CLASSIC_MCQ",
    soloMode: "classic",
    note: "استخر مشترک Vision (سرعت/بقا/…)",
  },
  {
    id: "career",
    titleFa: "مسیر باشگاهی",
    template: "CAREER_PATH",
    soloMode: "career",
  },
  {
    id: "higher",
    titleFa: "بیشتر یا کمتر",
    template: "HIGHER_LOWER",
    soloMode: "higher",
  },
  {
    id: "missing",
    titleFa: "ترکیب ناقص",
    template: "MISSING_XI",
    soloMode: "missing",
  },
  {
    id: "kit",
    titleFa: "کیت",
    template: "VISUAL_ASSET",
    visualKind: "kit",
    soloMode: "kit",
  },
  {
    id: "logo",
    titleFa: "لوگو",
    template: "VISUAL_ASSET",
    visualKind: "logo",
    soloMode: "logo",
  },
  {
    id: "silhouette",
    titleFa: "سایه",
    template: "VISUAL_ASSET",
    visualKind: "silhouette",
    soloMode: "silhouette",
  },
  {
    id: "stadium",
    titleFa: "استادیوم",
    template: "VISUAL_ASSET",
    visualKind: "stadium",
    soloMode: "stadium",
  },
];

const PACK_BY_ID = new Map(CONTENT_PACKS.map((p) => [p.id, p]));

export function getContentPack(id: string): ContentPackDef | null {
  return PACK_BY_ID.get(id as ContentPackId) ?? null;
}

export function parseDisabledSoloModes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => String(x).trim().toLowerCase())
    .filter(Boolean)
    .filter((id) => id in SOLO_MODE_META);
}

export async function getDisabledSoloModes(): Promise<string[]> {
  const cfg = await getGameConfig();
  const fromJson = parseDisabledSoloModes(cfg.disabledSoloModes);
  // Keep legacy boolean in sync for higher
  if (cfg.higherLowerEnabled === false && !fromJson.includes("higher")) {
    return [...fromJson, "higher"];
  }
  return fromJson;
}

export function isSoloModeDisabled(
  mode: SoloContentMode,
  disabled: string[],
  higherLowerEnabled?: boolean,
): boolean {
  if (mode === "higher" && higherLowerEnabled === false) return true;
  return disabled.includes(mode);
}

export async function setDisabledSoloModes(modes: string[]): Promise<string[]> {
  const cleaned = parseDisabledSoloModes(modes);
  const higherOff = cleaned.includes("higher");
  await prisma.gameConfig.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      disabledSoloModes: cleaned,
      higherLowerEnabled: !higherOff,
    },
    update: {
      disabledSoloModes: cleaned,
      higherLowerEnabled: !higherOff,
    },
  });
  invalidateGameConfigCache();
  return cleaned;
}

export type QuestionScopeFilter = {
  categorySlugs?: string[];
  packId?: ContentPackId;
  published?: boolean | null;
};

function packWhere(pack: ContentPackDef): Prisma.QuestionWhereInput {
  const where: Prisma.QuestionWhereInput = { template: pack.template };
  if (pack.visualKind) {
    where.payload = { path: ["kind"], equals: pack.visualKind };
  }
  return where;
}

export function buildQuestionWhere(scope: QuestionScopeFilter): Prisma.QuestionWhereInput {
  const and: Prisma.QuestionWhereInput[] = [];
  if (scope.packId) {
    const pack = getContentPack(scope.packId);
    if (pack) and.push(packWhere(pack));
  }
  if (scope.categorySlugs?.length) {
    and.push({
      categories: {
        some: { category: { slug: { in: scope.categorySlugs } } },
      },
    });
  }
  if (scope.published === true) and.push({ isPublished: true });
  if (scope.published === false) and.push({ isPublished: false });
  if (!and.length) return {};
  return and.length === 1 ? and[0]! : { AND: and };
}

function toExportQuestion(q: {
  key: string;
  promptFa: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctKey: string;
  difficulty: string;
  template: string;
  locale: string;
  isPublished: boolean;
  payload: unknown;
  categories: { category: { slug: string } }[];
}): ContentImportQuestion {
  return {
    key: q.key,
    categories: q.categories.map((c) => c.category.slug),
    template: q.template as ContentImportQuestion["template"],
    difficulty: q.difficulty as ContentImportQuestion["difficulty"],
    locale: q.locale,
    isPublished: q.isPublished,
    prompt: q.promptFa,
    options: [q.optionA, q.optionB, q.optionC, q.optionD],
    correct: q.correctKey as ContentImportQuestion["correct"],
    payload: (q.payload ?? null) as ContentImportQuestion["payload"],
  };
}

export async function exportContentPack(
  scope: QuestionScopeFilter,
): Promise<ContentImportPayload & { exportedAt: string; scope: QuestionScopeFilter }> {
  const where = buildQuestionWhere(scope);
  const rows = await prisma.question.findMany({
    where,
    orderBy: { key: "asc" },
    include: {
      categories: { include: { category: { select: { slug: true } } } },
    },
    take: 5_000,
  });

  const catSlugs = scope.categorySlugs?.length
    ? scope.categorySlugs
    : Array.from(new Set(rows.flatMap((q) => q.categories.map((c) => c.category.slug))));

  const categories = catSlugs.length
    ? await prisma.category.findMany({
        where: { slug: { in: catSlugs } },
        orderBy: { sortOrder: "asc" },
      })
    : [];

  return {
    version: CONTENT_IMPORT_VERSION,
    mode: "upsert",
    exportedAt: new Date().toISOString(),
    scope,
    defaultCategorySlugs: scope.categorySlugs?.length ? scope.categorySlugs : undefined,
    categories: categories.map((c) => ({
      slug: c.slug,
      titleFa: c.titleFa,
      titleEn: c.titleEn,
      scope: c.scope,
      allowedLocales: c.allowedLocales,
      isActive: c.isActive,
      sortOrder: c.sortOrder,
    })),
    questions: rows.map(toExportQuestion),
  };
}

export async function countInScope(scope: QuestionScopeFilter): Promise<number> {
  return prisma.question.count({ where: buildQuestionWhere(scope) });
}

export async function purgeInScope(
  scope: QuestionScopeFilter,
  opts: { dryRun: boolean },
): Promise<{ matched: number; deleted: number; dryRun: boolean }> {
  const where = buildQuestionWhere(scope);
  const matched = await prisma.question.count({ where });
  if (opts.dryRun || matched === 0) {
    return { matched, deleted: 0, dryRun: opts.dryRun };
  }
  // Delete links first via cascade on Question; QuestionCategory cascades from Question
  const result = await prisma.question.deleteMany({ where });
  return { matched, deleted: result.count, dryRun: false };
}

export const CONTENT_DELETE_MAX_KEYS = 500;
export const CONTENT_PUBLISH_MAX_KEYS = 500;

async function resolveQuestionsByKeysOrPrefix(opts: {
  keys?: string[];
  keyPrefix?: string;
  max: number;
}): Promise<{ key: string; isPublished: boolean }[]> {
  const keys = Array.from(
    new Set((opts.keys ?? []).map((k) => String(k).trim()).filter(Boolean)),
  );
  const keyPrefix = (opts.keyPrefix ?? "").trim();
  if (!keys.length && !keyPrefix) {
    throw Object.assign(new Error("keys یا keyPrefix لازم است"), { status: 400 });
  }
  if (keys.length > opts.max) {
    throw Object.assign(new Error(`حداکثر ${opts.max} کلید در هر درخواست`), {
      status: 400,
    });
  }

  const or: Prisma.QuestionWhereInput[] = [];
  if (keys.length) or.push({ key: { in: keys } });
  if (keyPrefix) or.push({ key: { startsWith: keyPrefix } });

  const matchedRows = await prisma.question.findMany({
    where: { OR: or },
    select: { key: true, isPublished: true },
    take: opts.max + 1,
  });
  if (matchedRows.length > opts.max) {
    throw Object.assign(
      new Error(`بیش از ${opts.max} سؤال با این فیلتر؛ keyPrefix را محدودتر کنید`),
      { status: 400 },
    );
  }
  return matchedRows;
}

/**
 * Content-team safe delete: unpublished questions only, by exact keys and/or keyPrefix.
 * Never touches published rows.
 */
export async function deleteUnpublishedQuestions(opts: {
  keys?: string[];
  keyPrefix?: string;
  dryRun: boolean;
}): Promise<{
  matched: number;
  deleted: number;
  dryRun: boolean;
  skippedPublished: number;
  keys: string[];
}> {
  const matchedRows = await resolveQuestionsByKeysOrPrefix({
    keys: opts.keys,
    keyPrefix: opts.keyPrefix,
    max: CONTENT_DELETE_MAX_KEYS,
  });

  const unpublished = matchedRows.filter((q) => !q.isPublished);
  const skippedPublished = matchedRows.length - unpublished.length;
  const targetKeys = unpublished.map((q) => q.key);

  if (opts.dryRun || targetKeys.length === 0) {
    return {
      matched: unpublished.length,
      deleted: 0,
      dryRun: opts.dryRun,
      skippedPublished,
      keys: targetKeys,
    };
  }

  const result = await prisma.question.deleteMany({
    where: { key: { in: targetKeys }, isPublished: false },
  });
  return {
    matched: unpublished.length,
    deleted: result.count,
    dryRun: false,
    skippedPublished,
    keys: targetKeys,
  };
}

/**
 * Content-team publish: set isPublished=true for matching unpublished questions.
 * Already-published keys are skipped (reported).
 */
export async function publishQuestionsByKeys(opts: {
  keys?: string[];
  keyPrefix?: string;
  dryRun: boolean;
}): Promise<{
  matched: number;
  published: number;
  dryRun: boolean;
  skippedAlreadyPublished: number;
  keys: string[];
}> {
  const matchedRows = await resolveQuestionsByKeysOrPrefix({
    keys: opts.keys,
    keyPrefix: opts.keyPrefix,
    max: CONTENT_PUBLISH_MAX_KEYS,
  });

  const unpublished = matchedRows.filter((q) => !q.isPublished);
  const skippedAlreadyPublished = matchedRows.length - unpublished.length;
  const targetKeys = unpublished.map((q) => q.key);

  if (opts.dryRun || targetKeys.length === 0) {
    return {
      matched: unpublished.length,
      published: 0,
      dryRun: opts.dryRun,
      skippedAlreadyPublished,
      keys: targetKeys,
    };
  }

  const result = await prisma.question.updateMany({
    where: { key: { in: targetKeys }, isPublished: false },
    data: { isPublished: true },
  });
  return {
    matched: unpublished.length,
    published: result.count,
    dryRun: false,
    skippedAlreadyPublished,
    keys: targetKeys,
  };
}

export async function getContentHubOverview() {
  const disabled = await getDisabledSoloModes();
  const cfg = await getGameConfig();

  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
    include: { _count: { select: { questions: true } } },
  });

  const packs = await Promise.all(
    CONTENT_PACKS.map(async (pack) => {
      const [total, published] = await Promise.all([
        prisma.question.count({ where: packWhere(pack) }),
        prisma.question.count({ where: { ...packWhere(pack), isPublished: true } }),
      ]);
      return {
        ...pack,
        total,
        published,
        enabled: !isSoloModeDisabled(pack.soloMode, disabled, cfg.higherLowerEnabled),
      };
    }),
  );

  return {
    categories: categories.map((c) => ({
      id: c.id,
      slug: c.slug,
      titleFa: c.titleFa,
      titleEn: c.titleEn,
      scope: c.scope,
      isActive: c.isActive,
      sortOrder: c.sortOrder,
      questionLinks: c._count.questions,
    })),
    packs,
    disabledSoloModes: disabled,
    higherLowerEnabled: cfg.higherLowerEnabled,
  };
}

export type AdminModeInventoryRow = {
  id: string;
  titleFa: string;
  href: string;
  published: number;
  total: number;
  unitFa: string;
  hint?: string;
  minPool?: number;
  enabled: boolean;
};

const VISION_HINT = "سرعت تا تمرین از همین بانک";

async function safeCount(
  run: () => Promise<number>,
): Promise<number> {
  try {
    return await run();
  } catch {
    return 0;
  }
}

/** Published/total content inventory per playable mode, for the admin dashboard. */
export async function getAdminModeInventory(): Promise<{
  modes: AdminModeInventoryRow[];
  sharedClassic: string;
}> {
  const disabled = await getDisabledSoloModes();
  const cfg = await getGameConfig();

  const packRows: AdminModeInventoryRow[] = await Promise.all(
    CONTENT_PACKS.map(async (pack) => {
      const [total, published] = await Promise.all([
        prisma.question.count({ where: packWhere(pack) }),
        prisma.question.count({
          where: { ...packWhere(pack), isPublished: true },
        }),
      ]);
      const meta = SOLO_MODE_META[pack.soloMode];
      return {
        id: pack.id,
        titleFa: pack.titleFa,
        href: pack.visualKind
          ? `/admin/questions?template=VISUAL_ASSET&visual=${pack.visualKind}`
          : `/admin/questions?template=${pack.template}`,
        published,
        total,
        unitFa: "سؤال",
        hint: pack.id === "classic" ? VISION_HINT : pack.note,
        minPool: meta.minPool,
        enabled: !isSoloModeDisabled(pack.soloMode, disabled, cfg.higherLowerEnabled),
      };
    }),
  );

  const clubWhere = {
    template: "CLASSIC_MCQ" as const,
    categories: { some: { category: { kind: "CLUB" as const, isActive: true } } },
  };

  const [clubTotal, clubPublished, mysteryTotal, mysteryPublished, xoTotal, xoReady, xoBoards] =
    await Promise.all([
      prisma.question.count({ where: clubWhere }),
      prisma.question.count({ where: { ...clubWhere, isPublished: true } }),
      safeCount(() => prisma.mysteryPuzzle.count()),
      safeCount(() => prisma.mysteryPuzzle.count({ where: { isPublished: true } })),
      safeCount(() => prisma.ticTacToePair.count()),
      safeCount(() =>
        prisma.ticTacToePair.count({ where: { answers: { some: {} } } }),
      ),
      safeCount(() => prisma.ticTacToe.count({ where: { isPublished: true } })),
    ]);

  const modes: AdminModeInventoryRow[] = [
    ...packRows,
    {
      id: "clubs",
      titleFa: "هفت خان باشگاهی",
      href: "/admin/clubs",
      published: clubPublished,
      total: clubTotal,
      unitFa: "سؤال",
      hint: "سؤال کلاسیک با دسته باشگاه",
      minPool: Math.max(1, cfg.clubMinPool || 5),
      enabled: cfg.clubPathEnabled !== false,
    },
    {
      id: "mystery",
      titleFa: "من کی هستم؟",
      href: "/admin/mystery",
      published: mysteryPublished,
      total: mysteryTotal,
      unitFa: "معما",
      hint: "پازل ۵ سرنخ",
      minPool: 1,
      enabled: true,
    },
    {
      id: "xo",
      titleFa: "جدول XO",
      href: "/admin/tic-tac-toe",
      published: xoReady,
      total: xoTotal,
      unitFa: "جفت",
      hint: xoBoards > 0 ? `${faNum(xoBoards)} جدول منتشر` : "هنوز جدول منتشر نیست",
      minPool: 9,
      enabled: true,
    },
  ];

  return { modes, sharedClassic: VISION_HINT };
}
