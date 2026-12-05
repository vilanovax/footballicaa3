import { readFileSync } from "fs";
import { join } from "path";
import {
  ContentScope,
  PrismaClient,
  QuestionDifficulty,
} from "@prisma/client";

const prisma = new PrismaClient();
const seedDir = join(__dirname, "seed");

type CatRow = {
  slug: string;
  titleFa: string;
  titleEn?: string;
  scope: "GLOBAL" | "IRAN_ONLY";
  allowedLocales: string[];
  sortOrder: number;
};

type QRow = {
  key: string;
  categories: string[];
  difficulty: keyof typeof QuestionDifficulty;
  locale: string;
  prompt: string;
  options: [string, string, string, string];
  correct: "A" | "B" | "C" | "D";
};

function loadJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(seedDir, name), "utf8")) as T;
}

async function main() {
  await prisma.gameConfig.upsert({
    where: { id: "default" },
    create: { id: "default", otpDevCode: "123456" },
    update: { otpDevCode: "123456" },
  });

  const categories = loadJson<CatRow[]>("categories.json");
  const questions = loadJson<QRow[]>("questions.json");

  const catIdBySlug = new Map<string, string>();

  for (const c of categories) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      create: {
        slug: c.slug,
        titleFa: c.titleFa,
        titleEn: c.titleEn,
        scope: ContentScope[c.scope],
        allowedLocales: c.allowedLocales,
        sortOrder: c.sortOrder,
        isActive: true,
      },
      update: {
        titleFa: c.titleFa,
        titleEn: c.titleEn,
        scope: ContentScope[c.scope],
        allowedLocales: c.allowedLocales,
        sortOrder: c.sortOrder,
        isActive: true,
      },
    });
    catIdBySlug.set(c.slug, row.id);
  }

  for (const q of questions) {
    const missing = q.categories.filter((s) => !catIdBySlug.has(s));
    if (missing.length) {
      throw new Error(`Question ${q.key}: unknown categories ${missing.join(",")}`);
    }

    const question = await prisma.question.upsert({
      where: { key: q.key },
      create: {
        key: q.key,
        promptFa: q.prompt,
        optionA: q.options[0],
        optionB: q.options[1],
        optionC: q.options[2],
        optionD: q.options[3],
        correctKey: q.correct,
        difficulty: QuestionDifficulty[q.difficulty],
        isPublished: true,
        locale: q.locale,
      },
      update: {
        promptFa: q.prompt,
        optionA: q.options[0],
        optionB: q.options[1],
        optionC: q.options[2],
        optionD: q.options[3],
        correctKey: q.correct,
        difficulty: QuestionDifficulty[q.difficulty],
        isPublished: true,
        locale: q.locale,
      },
    });

    await prisma.questionCategory.deleteMany({ where: { questionId: question.id } });
    await prisma.questionCategory.createMany({
      data: q.categories.map((slug) => ({
        questionId: question.id,
        categoryId: catIdBySlug.get(slug)!,
      })),
      skipDuplicates: true,
    });
  }

  // Remove legacy seed rows without editorial keys we still want? keep all keyed rows.
  await prisma.question.deleteMany({
    where: { key: { startsWith: "legacy_" } },
  });

  const missions = [
    {
      code: "daily_classic_3",
      titleFa: "۳ بازی کلاسیک انجام بده",
      period: "daily",
      metric: "classic_match",
      metricValue: 0,
      target: 3,
      xpReward: 50,
      coinReward: 15,
      moneyReward: 125,
    },
    {
      code: "daily_ranked_1",
      titleFa: "یک دوئل رتبه‌ای تکمیل کن",
      period: "daily",
      metric: "ranked_match",
      metricValue: 0,
      target: 1,
      xpReward: 100,
      coinReward: 30,
      moneyReward: 250,
    },
    {
      code: "daily_correct_10",
      titleFa: "به ۱۰ سؤال صحیح پاسخ بده",
      period: "daily",
      metric: "correct_answers",
      metricValue: 0,
      target: 10,
      xpReward: 25,
      coinReward: 6,
      moneyReward: 50,
    },
    {
      code: "weekly_ranked_wins_5",
      titleFa: "۵ برد در دوئل Ranked",
      period: "weekly",
      metric: "ranked_win",
      metricValue: 0,
      target: 5,
      xpReward: 300,
      coinReward: 90,
      moneyReward: 750,
    },
    {
      code: "weekly_solo_600",
      titleFa: "رکورد بالای ۶۰۰ در Classic",
      period: "weekly",
      metric: "solo_score_ge",
      metricValue: 600,
      target: 1,
      xpReward: 150,
      coinReward: 60,
      moneyReward: 500,
    },
    {
      code: "weekly_classic_10",
      titleFa: "۱۰ بازی کلاسیک این هفته",
      period: "weekly",
      metric: "classic_match",
      metricValue: 0,
      target: 10,
      xpReward: 200,
      coinReward: 60,
      moneyReward: 500,
    },
  ];

  for (const m of missions) {
    await prisma.missionDefinition.upsert({
      where: { code: m.code },
      create: { ...m, isActive: true },
      update: { ...m, isActive: true },
    });
  }

  console.log("Seed OK", {
    categories: await prisma.category.count(),
    questions: await prisma.question.count({ where: { isPublished: true } }),
    links: await prisma.questionCategory.count(),
    iranOnlyCats: await prisma.category.count({ where: { scope: "IRAN_ONLY" } }),
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
