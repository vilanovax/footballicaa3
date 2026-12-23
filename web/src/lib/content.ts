import { ContentScope, Prisma, QuestionDifficulty, QuestionTemplate } from "@prisma/client";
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

/** Lean row for deck building. `correctKey` stays server-side for grading. */
export type PlayableQuestion = {
  id: string;
  key: string;
  promptFa: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  difficulty: QuestionDifficulty;
  template: QuestionTemplate;
  payload: Prisma.JsonValue | null;
  /** Present when pool/loaders opt into instant client grading. */
  correctKey?: string;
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
 * - published + matching locale + template
 * - optional difficulty + category slug filter
 * - at least one category (optionally filtered by slug)
 * - EVERY linked category is active, allows locale, and
 *   if market=GLOBAL → scope must be GLOBAL (IRAN_ONLY excluded)
 *
 * Loads only fields needed for client decks (no correctKey).
 */
/** Strip scripts/events from seed SVG before sending to client. */
export function sanitizeKitSvg(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("<svg") || !trimmed.includes("</svg>")) return "";
  return trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, "")
    .replace(/javascript:/gi, "");
}

/** Kit shirts and logo marks keep shape and color; printed initials give the answer away. */
export function stripKitLetters(svg: string): string {
  return svg.replace(/<text\b[\s\S]*?<\/text>/gi, "");
}

export function stripVisualLetters(kind: string, svg: string): string {
  return kind === "kit" || kind === "logo" ? stripKitLetters(svg) : svg;
}

export async function findPlayableQuestions(opts: {
  market: ContentMarket;
  locale: string;
  categorySlugs?: string[];
  difficulty?: QuestionDifficulty;
  template?: QuestionTemplate;
  /** Filter VISUAL_ASSET by payload.kind (kit|logo|…). */
  visualKind?: "kit" | "logo" | "silhouette" | "stadium";
  /** Max pool size before random pick. Default scales with need. */
  take?: number;
}): Promise<PlayableQuestion[]> {
  const {
    market,
    locale,
    categorySlugs,
    difficulty,
    template = "CLASSIC_MCQ",
    visualKind,
    take = 80,
  } = opts;

  const categoryGate: Prisma.CategoryWhereInput = {
    isActive: true,
    allowedLocales: { has: locale },
    ...(market === "GLOBAL" ? { scope: ContentScope.GLOBAL } : {}),
  };

  const where: Prisma.QuestionWhereInput = {
    isPublished: true,
    locale,
    template,
    ...(difficulty ? { difficulty } : {}),
    ...(visualKind
      ? { payload: { path: ["kind"], equals: visualKind } }
      : {}),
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
      difficulty: true,
      template: true,
      payload: true,
      correctKey: true,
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

/** Kit and logo prompts stay generic; colors, stripes, and club names are the giveaway. */
export function playPrompt(q: PlayableQuestion) {
  if (q.template !== "VISUAL_ASSET" || !q.payload || typeof q.payload !== "object") {
    return q.promptFa;
  }
  const kind = (q.payload as { kind?: unknown }).kind;
  if (kind === "kit") return "این پیراهن مال کدام باشگاه است؟";
  if (kind === "logo") return "این لوگو مال کدام باشگاه است؟";
  return q.promptFa;
}

/**
 * Client deck question.
 * Never ships `correctKey` — answers are graded only by /answer after submit.
 * Never sends HL numeric answers in payload either.
 */
export function toClientQuestion(
  q: PlayableQuestion,
  index: number,
  opts?: { includeSvg?: boolean },
): {
  index: number;
  id: string;
  prompt: string;
  category: string;
  difficulty: QuestionDifficulty;
  template: QuestionTemplate;
  options: { key: string; text: string }[];
  payload: unknown;
} {
  let payload: unknown = null;
  if (q.template === "CAREER_PATH" && q.payload && typeof q.payload === "object") {
    const raw = q.payload as { clubs?: unknown; hint?: unknown };
    payload = {
      clubs: Array.isArray(raw.clubs) ? raw.clubs : [],
      hint: typeof raw.hint === "string" ? raw.hint : undefined,
    };
  } else if (q.template === "HIGHER_LOWER" && q.payload && typeof q.payload === "object") {
    const raw = q.payload as {
      statLabelFa?: unknown;
      anchor?: { name?: unknown };
      challenge?: { name?: unknown };
    };
    // Anchor value is visible. Challenge value stays server-side until the answer.
    const anchorValue = (raw.anchor as { value?: unknown } | undefined)?.value;
    payload = {
      statLabelFa: typeof raw.statLabelFa === "string" ? raw.statLabelFa : "",
      anchor: {
        name: String(raw.anchor?.name ?? ""),
        ...(typeof anchorValue === "number" ? { value: anchorValue } : {}),
      },
      challenge: { name: String(raw.challenge?.name ?? "") },
    };
  } else if (q.template === "MISSING_XI" && q.payload && typeof q.payload === "object") {
    const raw = q.payload as {
      teamName?: unknown;
      formation?: unknown;
      blankIndex?: unknown;
      slots?: { pos?: unknown; name?: unknown }[];
    };
    payload = {
      teamName: typeof raw.teamName === "string" ? raw.teamName : "",
      formation: typeof raw.formation === "string" ? raw.formation : undefined,
      blankIndex: typeof raw.blankIndex === "number" ? raw.blankIndex : 0,
      slots: Array.isArray(raw.slots)
        ? raw.slots.map((s) => ({
            pos: String(s?.pos ?? ""),
            name: s?.name == null || s.name === "" ? null : String(s.name),
          }))
        : [],
    };
  } else if (q.template === "VISUAL_ASSET" && q.payload && typeof q.payload === "object") {
    const raw = q.payload as {
      kind?: unknown;
      season?: unknown;
      leagueFa?: unknown;
      hardZoom?: unknown;
      hintFa?: unknown;
      showHint?: unknown;
      cityFa?: unknown;
      eraFa?: unknown;
      showCity?: unknown;
      svg?: unknown;
    };
    const kind =
      raw.kind === "logo" ||
      raw.kind === "silhouette" ||
      raw.kind === "stadium" ||
      raw.kind === "kit"
        ? raw.kind
        : "kit";
    const showHint = raw.showHint === true;
    const showCity = raw.showCity === true;
    // Omit inline SVG from deck payloads — client lazy-loads via /api/content/visual/[id].
    // Optionally keep first-question svg when includeSvg is true (warm start).
    const includeSvg = opts?.includeSvg === true;
    const cleaned =
      includeSvg && typeof raw.svg === "string" ? sanitizeKitSvg(raw.svg) : "";
    const svg = cleaned ? stripVisualLetters(kind, cleaned) : undefined;
    payload = {
      kind,
      season: typeof raw.season === "string" ? raw.season : undefined,
      leagueFa: typeof raw.leagueFa === "string" ? raw.leagueFa : undefined,
      hardZoom: raw.hardZoom === true,
      showHint,
      showCity,
      // Only send hint text when flags allow (hard = no leak).
      hintFa:
        showHint && typeof raw.hintFa === "string" ? raw.hintFa : undefined,
      cityFa:
        showCity && typeof raw.cityFa === "string" ? raw.cityFa : undefined,
      eraFa: typeof raw.eraFa === "string" ? raw.eraFa : undefined,
      needsSvg: true,
      ...(svg ? { svg } : {}),
    };
  }

  const options =
    q.template === "HIGHER_LOWER"
      ? [
          { key: "A", text: q.optionA || "بیشتر" },
          { key: "B", text: q.optionB || "کمتر" },
        ]
      : shuffleInPlace([
          { key: "A", text: q.optionA },
          { key: "B", text: q.optionB },
          { key: "C", text: q.optionC },
          { key: "D", text: q.optionD },
        ]);

  return {
    index,
    id: q.id,
    // Editorial slugs can leak the answer (e.g. "…-36-goals") — never ship to clients.
    prompt: playPrompt(q),
    category: primaryCategoryTitle(q),
    difficulty: q.difficulty,
    template: q.template,
    options,
    payload,
  };
}
