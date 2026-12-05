import { readFileSync } from "fs";
import { join } from "path";
import {
  ContentScope,
  Prisma,
  PrismaClient,
  QuestionDifficulty,
  QuestionTemplate,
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
  template?: keyof typeof QuestionTemplate;
  payload?: Prisma.InputJsonValue;
};

function loadJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(seedDir, name), "utf8")) as T;
}

async function upsertQuestions(
  rows: QRow[],
  catIdBySlug: Map<string, string>,
  template: QuestionTemplate,
) {
  for (const q of rows) {
    const missing = q.categories.filter((s) => !catIdBySlug.has(s));
    if (missing.length) {
      throw new Error(`Question ${q.key}: unknown categories ${missing.join(",")}`);
    }

    const tpl = q.template ? QuestionTemplate[q.template] : template;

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
        template: tpl,
        payload: q.payload ?? Prisma.JsonNull,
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
        template: tpl,
        payload: q.payload ?? Prisma.JsonNull,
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
}

async function main() {
  await prisma.gameConfig.upsert({
    where: { id: "default" },
    create: { id: "default", otpDevCode: "123456" },
    update: { otpDevCode: "123456" },
  });

  const categories = loadJson<CatRow[]>("categories.json");
  const questions = [
    ...loadJson<QRow[]>("questions.json"),
    ...loadJson<QRow[]>("questions-extra.json"),
    ...loadJson<QRow[]>("questions-extra-2.json"),
  ];
  const career = loadJson<QRow[]>("career.json");
  const higher = loadJson<QRow[]>("higher.json");
  const missingXi = loadJson<QRow[]>("missing-xi.json");
  const kits = loadJson<QRow[]>("kit.json");
  const logos = loadJson<QRow[]>("logo.json");
  const silhouettes = loadJson<QRow[]>("silhouette.json");
  const stadiums = loadJson<QRow[]>("stadium.json");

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

  await upsertQuestions(questions, catIdBySlug, QuestionTemplate.CLASSIC_MCQ);
  await upsertQuestions(career, catIdBySlug, QuestionTemplate.CAREER_PATH);
  await upsertQuestions(higher, catIdBySlug, QuestionTemplate.HIGHER_LOWER);
  await upsertQuestions(missingXi, catIdBySlug, QuestionTemplate.MISSING_XI);
  await upsertQuestions(kits, catIdBySlug, QuestionTemplate.VISUAL_ASSET);
  await upsertQuestions(logos, catIdBySlug, QuestionTemplate.VISUAL_ASSET);
  await upsertQuestions(silhouettes, catIdBySlug, QuestionTemplate.VISUAL_ASSET);
  await upsertQuestions(stadiums, catIdBySlug, QuestionTemplate.VISUAL_ASSET);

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
      code: "daily_challenge_1",
      titleFa: "چالش امروز را کامل کن",
      period: "daily",
      metric: "daily_challenge",
      metricValue: 0,
      target: 1,
      xpReward: 80,
      coinReward: 25,
      moneyReward: 200,
    },
    {
      code: "daily_career_1",
      titleFa: "یک مسیر باشگاهی کامل کن",
      period: "daily",
      metric: "career_match",
      metricValue: 0,
      target: 1,
      xpReward: 60,
      coinReward: 18,
      moneyReward: 150,
    },
    {
      code: "daily_higher_1",
      titleFa: "یک بیشتر/کمتر کامل کن",
      period: "daily",
      metric: "higher_match",
      metricValue: 0,
      target: 1,
      xpReward: 60,
      coinReward: 18,
      moneyReward: 150,
    },
    {
      code: "daily_missing_1",
      titleFa: "یک ترکیب ناقص کامل کن",
      period: "daily",
      metric: "missing_match",
      metricValue: 0,
      target: 1,
      xpReward: 70,
      coinReward: 20,
      moneyReward: 160,
    },
    {
      code: "daily_kit_1",
      titleFa: "یک کیت کوئیز کامل کن",
      period: "daily",
      metric: "kit_match",
      metricValue: 0,
      target: 1,
      xpReward: 70,
      coinReward: 20,
      moneyReward: 160,
    },
    {
      code: "daily_logo_1",
      titleFa: "یک لوگو کوئیز کامل کن",
      period: "daily",
      metric: "logo_match",
      metricValue: 0,
      target: 1,
      xpReward: 70,
      coinReward: 20,
      moneyReward: 160,
    },
    {
      code: "daily_silhouette_1",
      titleFa: "یک سایه بازیکن کامل کن",
      period: "daily",
      metric: "silhouette_match",
      metricValue: 0,
      target: 1,
      xpReward: 75,
      coinReward: 22,
      moneyReward: 170,
    },
    {
      code: "daily_stadium_1",
      titleFa: "یک استادیوم کامل کن",
      period: "daily",
      metric: "stadium_match",
      metricValue: 0,
      target: 1,
      xpReward: 75,
      coinReward: 22,
      moneyReward: 170,
    },
    {
      code: "daily_speed_1",
      titleFa: "یک راند سرعت کامل کن",
      period: "daily",
      metric: "speed_match",
      metricValue: 0,
      target: 1,
      xpReward: 90,
      coinReward: 25,
      moneyReward: 200,
    },
    {
      code: "daily_survival_1",
      titleFa: "یک بقا کامل کن",
      period: "daily",
      metric: "survival_match",
      metricValue: 0,
      target: 1,
      xpReward: 90,
      coinReward: 25,
      moneyReward: 200,
    },
    {
      code: "daily_streak_1",
      titleFa: "یک استریک کامل کن",
      period: "daily",
      metric: "streak_match",
      metricValue: 0,
      target: 1,
      xpReward: 95,
      coinReward: 28,
      moneyReward: 220,
    },
    {
      code: "daily_marathon_1",
      titleFa: "یک ماراتن کامل کن",
      period: "daily",
      metric: "marathon_match",
      metricValue: 0,
      target: 1,
      xpReward: 120,
      coinReward: 35,
      moneyReward: 280,
    },
    {
      code: "daily_penalty_1",
      titleFa: "یک پنالتی کامل کن",
      period: "daily",
      metric: "penalty_match",
      metricValue: 0,
      target: 1,
      xpReward: 70,
      coinReward: 20,
      moneyReward: 150,
    },
    {
      code: "weekly_vision_3",
      titleFa: "۳ مود Vision کامل کن",
      period: "weekly",
      metric: "vision_match",
      metricValue: 0,
      target: 3,
      xpReward: 250,
      coinReward: 80,
      moneyReward: 600,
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
    {
      code: "weekly_content_5",
      titleFa: "۵ مود محتوایی (مسیر/بیشتر)",
      period: "weekly",
      metric: "content_mode_match",
      metricValue: 0,
      target: 5,
      xpReward: 220,
      coinReward: 70,
      moneyReward: 550,
    },
  ];

  for (const m of missions) {
    await prisma.missionDefinition.upsert({
      where: { code: m.code },
      create: { ...m, isActive: true },
      update: { ...m, isActive: true },
    });
  }

  const { ensureSeedBotPersonas } = await import("../src/lib/bot-persona");
  await ensureSeedBotPersonas();

  console.log("Seed OK", {
    categories: await prisma.category.count(),
    classic: await prisma.question.count({
      where: { isPublished: true, template: "CLASSIC_MCQ" },
    }),
    career: await prisma.question.count({
      where: { isPublished: true, template: "CAREER_PATH" },
    }),
    higher: await prisma.question.count({
      where: { isPublished: true, template: "HIGHER_LOWER" },
    }),
    missingXi: await prisma.question.count({
      where: { isPublished: true, template: "MISSING_XI" },
    }),
    kit: await prisma.question.count({
      where: {
        isPublished: true,
        template: "VISUAL_ASSET",
        payload: { path: ["kind"], equals: "kit" },
      },
    }),
    logo: await prisma.question.count({
      where: {
        isPublished: true,
        template: "VISUAL_ASSET",
        payload: { path: ["kind"], equals: "logo" },
      },
    }),
    silhouette: await prisma.question.count({
      where: {
        isPublished: true,
        template: "VISUAL_ASSET",
        payload: { path: ["kind"], equals: "silhouette" },
      },
    }),
    stadium: await prisma.question.count({
      where: {
        isPublished: true,
        template: "VISUAL_ASSET",
        payload: { path: ["kind"], equals: "stadium" },
      },
    }),
    links: await prisma.questionCategory.count(),
    botPersonas: await prisma.botPersona.count(),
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
