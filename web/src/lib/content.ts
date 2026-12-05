import { ContentScope, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export type ContentMarket = "IR" | "GLOBAL";

export function parseMarket(raw: unknown): ContentMarket {
  return raw === "GLOBAL" ? "GLOBAL" : "IR";
}

export function parseLocale(raw: unknown): string {
  if (typeof raw === "string" && raw.trim()) return raw.trim().toLowerCase();
  return "fa";
}

/** Fisher–Yates — unbiased shuffle. */
export function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return items;
}

export function pickRandom<T>(items: T[], count: number): T[] {
  if (count >= items.length) return shuffleInPlace([...items]);
  const copy = [...items];
  shuffleInPlace(copy);
  return copy.slice(0, count);
}

/** Lean row for deck building — no correctKey (graded by id later). */
export type PlayableQuestion = {
  id: string;
  key: string;
  promptFa: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  categories: {
    category: {
      slug: string;
      titleFa: string;
      scope: ContentScope;
      sortOrder: number;
    };
  }[];
};

/**
 * Playable pool rules:
 * - published + matching locale
 * - at least one category (optionally filtered by slug)
 * - EVERY linked category is active, allows locale, and
 *   if market=GLOBAL → scope must be GLOBAL (IRAN_ONLY excluded)
 *
 * Loads only fields needed for client decks (no correctKey).
 */
export async function findPlayableQuestions(opts: {
  market: ContentMarket;
  locale: string;
  categorySlugs?: string[];
  /** Max pool size before random pick. Default scales with need. */
  take?: number;
}): Promise<PlayableQuestion[]> {
  const { market, locale, categorySlugs, take = 80 } = opts;

  const categoryGate: Prisma.CategoryWhereInput = {
    isActive: true,
    allowedLocales: { has: locale },
    ...(market === "GLOBAL" ? { scope: ContentScope.GLOBAL } : {}),
  };

  const where: Prisma.QuestionWhereInput = {
    isPublished: true,
    locale,
    AND: [
      {
        categories: {
          some: categorySlugs?.length
            ? { category: { ...categoryGate, slug: { in: categorySlugs } } }
            : { category: categoryGate },
        },
      },
      {
        categories: {
          every: { category: categoryGate },
        },
      },
    ],
  };

  return prisma.question.findMany({
    where,
    select: {
      id: true,
      key: true,
      promptFa: true,
      optionA: true,
      optionB: true,
      optionC: true,
      optionD: true,
      categories: {
        select: {
          category: {
            select: {
              slug: true,
              titleFa: true,
              scope: true,
              sortOrder: true,
            },
          },
        },
        orderBy: { category: { sortOrder: "asc" } },
      },
    },
    take,
  });
}

/** Pool size large enough to sample `count` without scanning entire bank. */
export function poolTakeFor(count: number) {
  return Math.min(300, Math.max(40, count * 8));
}

export function primaryCategoryTitle(q: PlayableQuestion) {
  return q.categories[0]?.category.titleFa ?? "عمومی";
}
