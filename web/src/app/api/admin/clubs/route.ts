import { NextResponse } from "next/server";
import { CategoryKind, ContentScope } from "@prisma/client";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import {
  CLUB_KHAN_COUNT,
  DEFAULT_CLUB_KHANS,
  parseClubKhans,
  parseDifficultyLevel,
  type ClubKhanDef,
} from "@/lib/club-path";
import { getGameConfig, invalidateGameConfigCache } from "@/lib/game-config";
import { prisma } from "@/lib/db";

type DiffCounts = Record<string, number>;

function emptyDiff(): DiffCounts {
  return { EASY: 0, MEDIUM: 0, HARD: 0, EXPERT: 0, LEGENDARY: 0 };
}

export async function GET() {
  try {
    await requireAdmin();
    const cfg = await getGameConfig();
    const khans = parseClubKhans(cfg.clubBadgeTiers);
    const minPool = Math.max(1, cfg.clubMinPool || 5);
    const questionCount = Math.max(5, Math.min(30, cfg.clubQuestionCount || 10));
    const maxWrongs = Math.max(1, Math.min(10, cfg.clubMaxWrongs || 3));

    const clubs = await prisma.category.findMany({
      where: { kind: "CLUB" },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        slug: true,
        titleFa: true,
        titleEn: true,
        scope: true,
        isActive: true,
        sortOrder: true,
      },
    });

    const clubIds = clubs.map((c) => c.id);
    const links =
      clubIds.length === 0
        ? []
        : await prisma.questionCategory.findMany({
            where: {
              categoryId: { in: clubIds },
              question: {
                isPublished: true,
                template: "CLASSIC_MCQ",
                locale: "fa",
              },
            },
            select: {
              categoryId: true,
              question: { select: { difficulty: true } },
            },
          });

    const byCat = new Map<string, DiffCounts>();
    for (const id of clubIds) byCat.set(id, emptyDiff());
    for (const row of links) {
      const bag = byCat.get(row.categoryId) ?? emptyDiff();
      const d = row.question.difficulty;
      bag[d] = (bag[d] ?? 0) + 1;
      byCat.set(row.categoryId, bag);
    }

    // Same threshold as solo/start club fallback: preferred pool needs >= min(questionCount, 5)
    const preferredNeeded = Math.min(5, questionCount);

    const clubViews = clubs.map((c) => {
      const byDifficulty = byCat.get(c.id) ?? emptyDiff();
      const poolTotal = Object.values(byDifficulty).reduce((a, b) => a + b, 0);
      const khanPools = khans.map((k) => {
        const preferred = byDifficulty[k.difficulty] ?? 0;
        const okPreferred = preferred >= preferredNeeded;
        const okTotal = poolTotal >= minPool;
        return {
          khan: k.khan,
          code: k.code,
          titleFa: k.titleFa,
          difficulty: k.difficulty,
          preferredPool: preferred,
          preferredNeeded,
          status: !okTotal
            ? "blocked"
            : okPreferred
              ? "ready"
              : "fallback",
        } as const;
      });
      return {
        id: c.id,
        slug: c.slug,
        titleFa: c.titleFa,
        titleEn: c.titleEn,
        scope: c.scope,
        isActive: c.isActive,
        sortOrder: c.sortOrder,
        poolTotal,
        byDifficulty,
        playable: poolTotal >= minPool && c.isActive,
        khanPools,
      };
    });

    return NextResponse.json({
      ok: true,
      settings: {
        clubPathEnabled: cfg.clubPathEnabled !== false,
        clubMinPool: minPool,
        clubQuestionCount: questionCount,
        clubMaxWrongs: maxWrongs,
      },
      preferredNeeded,
      khans,
      defaults: DEFAULT_CLUB_KHANS,
      khanCount: CLUB_KHAN_COUNT,
      clubs: clubViews,
      howTo: {
        summary:
          "هر باشگاه یک دسته است؛ سؤال‌های کلاسیک را به همان دسته تگ کن. هر خان از بانک همان باشگاه با سختی مشخصش سؤال برمی‌دارد.",
        steps: [
          "باشگاه را از همین صفحه بساز (یا از seed).",
          "در بانک سؤال، سؤال بساز/وارد کن و دستهٔ آن باشگاه را تگ کن؛ سختی سؤال را درست بگذار.",
          "نردبان ۷ خان، عنوان بج و سختی ترجیحی هر خان را اینجا ویرایش و ذخیره کن.",
          `اگر برای سختی یک خان کمتر از ${preferredNeeded} سؤال باشد، بازی از کل بانک همان باشگاه برمی‌دارد (وضعیت «از کل بانک»).`,
          "باشگاه وقتی «قابل بازی» است که فعال باشد و بانک کلش به حداقل بانک برسد.",
        ],
      },
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      settings?: {
        clubPathEnabled?: boolean;
        clubMinPool?: number;
        clubQuestionCount?: number;
        clubMaxWrongs?: number;
      };
      khans?: unknown;
    };

    const data: Record<string, unknown> = {};
    const errors: string[] = [];

    if (body.settings) {
      if (typeof body.settings.clubPathEnabled === "boolean") {
        data.clubPathEnabled = body.settings.clubPathEnabled;
      }
      if (typeof body.settings.clubMinPool === "number") {
        const n = Math.floor(body.settings.clubMinPool);
        if (n < 1 || n > 50) errors.push("clubMinPool باید ۱–۵۰ باشد");
        else data.clubMinPool = n;
      }
      if (typeof body.settings.clubQuestionCount === "number") {
        const n = Math.floor(body.settings.clubQuestionCount);
        if (n < 5 || n > 30) errors.push("clubQuestionCount باید ۵–۳۰ باشد");
        else data.clubQuestionCount = n;
      }
      if (typeof body.settings.clubMaxWrongs === "number") {
        const n = Math.floor(body.settings.clubMaxWrongs);
        if (n < 1 || n > 10) errors.push("clubMaxWrongs باید ۱–۱۰ باشد");
        else data.clubMaxWrongs = n;
      }
    }

    let clubTouched = false;
    const clubPatch = (body as { club?: Record<string, unknown> }).club;
    if (clubPatch && typeof clubPatch.id === "string") {
      const clubUpdate: {
        isActive?: boolean;
        titleFa?: string;
        sortOrder?: number;
      } = {};
      if (typeof clubPatch.isActive === "boolean") clubUpdate.isActive = clubPatch.isActive;
      if (typeof clubPatch.titleFa === "string" && clubPatch.titleFa.trim()) {
        clubUpdate.titleFa = clubPatch.titleFa.trim();
      }
      if (typeof clubPatch.sortOrder === "number") {
        clubUpdate.sortOrder = Math.floor(clubPatch.sortOrder);
      }
      if (Object.keys(clubUpdate).length) {
        const existing = await prisma.category.findFirst({
          where: { id: clubPatch.id, kind: "CLUB" },
          select: { id: true },
        });
        if (!existing) {
          return NextResponse.json({ ok: false, error: "باشگاه پیدا نشد" }, { status: 404 });
        }
        await prisma.category.update({
          where: { id: clubPatch.id },
          data: clubUpdate,
        });
        clubTouched = true;
      }
    }

    if (body.khans !== undefined) {
      if (!Array.isArray(body.khans) || body.khans.length !== CLUB_KHAN_COUNT) {
        errors.push(`باید دقیقاً ${CLUB_KHAN_COUNT} خان بفرستی`);
      } else {
        const parsed: ClubKhanDef[] = [];
        for (let i = 0; i < body.khans.length; i++) {
          const row = body.khans[i];
          if (!row || typeof row !== "object") {
            errors.push(`خان ${i + 1} نامعتبر`);
            continue;
          }
          const r = row as Record<string, unknown>;
          const khan = Math.floor(Number(r.khan));
          if (khan !== i + 1) {
            errors.push(`ترتیب خان باید ۱ تا ۷ باشد (ردیف ${i + 1})`);
            continue;
          }
          const code =
            typeof r.code === "string" && r.code.trim()
              ? r.code.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "")
              : `khan${khan}`;
          const titleFa =
            typeof r.titleFa === "string" ? r.titleFa.trim() : "";
          if (!titleFa || titleFa.length > 48) {
            errors.push(`عنوان خان ${khan} لازم است (حداکثر ۴۸)`);
            continue;
          }
          const difficulty = parseDifficultyLevel(r.difficulty);
          if (!difficulty) {
            errors.push(`سختی خان ${khan} نامعتبر`);
            continue;
          }
          parsed.push({
            khan,
            code: code || `khan${khan}`,
            titleFa,
            difficulty,
            sortOrder: khan * 10,
          });
        }
        if (!errors.length && parsed.length === CLUB_KHAN_COUNT) {
          data.clubBadgeTiers = parsed;
        }
      }
    }

    if (errors.length) {
      return NextResponse.json({ ok: false, error: errors.join(" · ") }, { status: 400 });
    }
    if (!Object.keys(data).length && !clubTouched) {
      return NextResponse.json({ ok: false, error: "چیزی برای ذخیره نیست" }, { status: 400 });
    }

    if (Object.keys(data).length) {
      await prisma.gameConfig.upsert({
        where: { id: "default" },
        create: { id: "default", ...(data as object) },
        update: data as object,
      });
      invalidateGameConfigCache();
    }

    return GET();
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

/** Create a new CLUB category for Club Path. */
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = (await req.json()) as {
      slug?: string;
      titleFa?: string;
      titleEn?: string;
      scope?: string;
      sortOrder?: number;
    };
    let slug = (body.slug ?? "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
    const titleFa = (body.titleFa ?? "").trim();
    if (!titleFa) {
      return NextResponse.json({ ok: false, error: "titleFa لازم است" }, { status: 400 });
    }
    if (!slug) {
      slug = `club-${Date.now().toString(36)}`;
    }
    if (!slug.startsWith("club-")) slug = `club-${slug}`;

    const scope = body.scope === "IRAN_ONLY" ? ContentScope.IRAN_ONLY : ContentScope.GLOBAL;
    const row = await prisma.category.create({
      data: {
        slug,
        titleFa,
        titleEn: body.titleEn?.trim() || null,
        scope,
        kind: CategoryKind.CLUB,
        allowedLocales: scope === ContentScope.IRAN_ONLY ? ["fa"] : ["fa", "en", "ar"],
        isActive: true,
        sortOrder: typeof body.sortOrder === "number" ? Math.floor(body.sortOrder) : 300,
      },
    });

    return NextResponse.json({
      ok: true,
      club: {
        id: row.id,
        slug: row.slug,
        titleFa: row.titleFa,
      },
    });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json({ ok: false, error: "این slug تکراری است" }, { status: 400 });
    }
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
