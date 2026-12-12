import { readFileSync } from "fs";
import { join } from "path";
import {
  CategoryKind,
  ContentScope,
  Prisma,
  PrismaClient,
  QuestionDifficulty,
  QuestionTemplate,
} from "@prisma/client";
import { compileAnswer } from "../src/lib/grid/names";
import { buildFootballerLookupKeys, parseClues } from "../src/lib/mystery";

const prisma = new PrismaClient();
const seedDir = join(__dirname, "seed");

type CatRow = {
  slug: string;
  titleFa: string;
  titleEn?: string;
  scope: "GLOBAL" | "IRAN_ONLY";
  kind?: "THEME" | "LEAGUE" | "CLUB";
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

async function withRetry<T>(label: string, fn: () => Promise<T>, attempts = 4): Promise<T> {
  let last: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      const msg = e instanceof Error ? e.message : String(e);
      const retryable =
        /P1017|closed the connection|Can't reach|timed out|ECONNRESET|ETIMEDOUT/i.test(
          msg,
        );
      if (!retryable || i === attempts) throw e;
      const wait = 500 * i * i;
      console.warn(`retry ${label} (${i}/${attempts}) after ${wait}ms: ${msg}`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw last;
}

async function upsertQuestions(
  rows: QRow[],
  catIdBySlug: Map<string, string>,
  template: QuestionTemplate,
) {
  const linkRows: { questionId: string; categoryId: string }[] = [];
  const questionIds: string[] = [];

  for (const [idx, q] of rows.entries()) {
    const missing = q.categories.filter((s) => !catIdBySlug.has(s));
    if (missing.length) {
      throw new Error(`Question ${q.key}: unknown categories ${missing.join(",")}`);
    }

    const tpl = q.template ? QuestionTemplate[q.template] : template;

    const question = await withRetry(`upsert:${q.key}`, () =>
      prisma.question.upsert({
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
      }),
    );

    questionIds.push(question.id);
    for (const slug of q.categories) {
      linkRows.push({ questionId: question.id, categoryId: catIdBySlug.get(slug)! });
    }
    if ((idx + 1) % 50 === 0) {
      console.log(`  … ${template} ${idx + 1}/${rows.length}`);
    }
  }

  if (questionIds.length) {
    await withRetry(`clear-links:${template}`, () =>
      prisma.questionCategory.deleteMany({
        where: { questionId: { in: questionIds } },
      }),
    );
    // createMany in chunks to avoid payload/timeouts on remote Postgres
    const chunk = 200;
    for (let i = 0; i < linkRows.length; i += chunk) {
      const slice = linkRows.slice(i, i + chunk);
      await withRetry(`links:${template}:${i}`, () =>
        prisma.questionCategory.createMany({ data: slice, skipDuplicates: true }),
      );
    }
  }
}

async function seedSampleGrid() {
  const { orderedClubIds, writeBoardSnapshot } = await import("../src/lib/grid/pairs");

  const clubDefs = [
    { key: "barcelona", titleFa: "بارسلونا" },
    { key: "real-madrid", titleFa: "رئال مادرید" },
    { key: "juventus", titleFa: "یوونتوس" },
    { key: "milan", titleFa: "میلان" },
    { key: "chelsea", titleFa: "چلسی" },
    { key: "man-utd", titleFa: "منچستر یونایتد" },
    { key: "inter", titleFa: "اینتر" },
    { key: "arsenal", titleFa: "آرسنال" },
    { key: "liverpool", titleFa: "لیورپول" },
    { key: "psg", titleFa: "پاری سن ژرمن" },
    { key: "persepolis", titleFa: "پرسپولیس" },
    { key: "esteghlal", titleFa: "استقلال" },
    { key: "sepahan", titleFa: "سپاهان" },
    { key: "tractor", titleFa: "تراکتور" },
    { key: "foolad", titleFa: "فولاد" },
    { key: "zobahan", titleFa: "ذوب‌آهن" },
  ] as const;

  const clubId = new Map<string, string>();
  for (const def of clubDefs) {
    const club = await prisma.ticTacToeClub.upsert({
      where: { key: def.key },
      create: { key: def.key, titleFa: def.titleFa, locale: "fa" },
      update: { titleFa: def.titleFa, locale: "fa" },
    });
    clubId.set(def.key, club.id);
  }

  const pairDefs: {
    a: string;
    b: string;
    answers: { canonical: string; aliases?: string[] }[];
  }[] = [
    {
      a: "barcelona",
      b: "milan",
      answers: [
        { canonical: "رونالدینیو", aliases: ["Ronaldinho", "رونالدینهو"] },
        { canonical: "ریوالدو", aliases: ["Rivaldo"] },
        { canonical: "رونالدو نازاریو", aliases: ["Ronaldo Nazario"] },
        { canonical: "ساموئل اتوئو", aliases: ["Samuel Eto'o", "اتوئو"] },
      ],
    },
    {
      a: "barcelona",
      b: "chelsea",
      answers: [
        { canonical: "دکو", aliases: ["Deco"] },
        { canonical: "سسک فابرگاس", aliases: ["Cesc Fabregas", "فابرگاس"] },
        { canonical: "پدرو", aliases: ["Pedro"] },
        { canonical: "الکساندر هلب", aliases: ["Alexander Hleb"] },
      ],
    },
    {
      a: "barcelona",
      b: "man-utd",
      answers: [
        { canonical: "لوران بلان", aliases: ["Laurent Blanc"] },
        { canonical: "مارک هیوز", aliases: ["Mark Hughes"] },
        { canonical: "هنریک لارسون", aliases: ["Henrik Larsson"] },
      ],
    },
    {
      a: "real-madrid",
      b: "milan",
      answers: [
        { canonical: "کاکا", aliases: ["Kaka"] },
        { canonical: "سیدورف", aliases: ["Seedorf"] },
        { canonical: "رونالدو نازاریو", aliases: ["Ronaldo Nazario"] },
      ],
    },
    {
      a: "real-madrid",
      b: "chelsea",
      answers: [
        { canonical: "ادن آزار", aliases: ["Eden Hazard"] },
        { canonical: "تیبو کورتوا", aliases: ["Thibaut Courtois"] },
        { canonical: "ماتئو کواچیچ", aliases: ["Mateo Kovacic"] },
      ],
    },
    {
      a: "real-madrid",
      b: "man-utd",
      answers: [
        { canonical: "کریستیانو رونالدو", aliases: ["Cristiano Ronaldo", "رونالدو"] },
        { canonical: "دیوید بکام", aliases: ["David Beckham"] },
        { canonical: "رافائل واران", aliases: ["Raphael Varane"] },
        { canonical: "مایکل اوون", aliases: ["Michael Owen"] },
      ],
    },
    {
      a: "juventus",
      b: "milan",
      answers: [
        { canonical: "زلاتان ابراهیموویچ", aliases: ["Zlatan Ibrahimovic", "ابراهیموویچ"] },
        { canonical: "آندره آ پیرلو", aliases: ["Andrea Pirlo", "پیرلو"] },
        { canonical: "ادگار داویدس", aliases: ["Edgar Davids"] },
      ],
    },
    {
      a: "juventus",
      b: "chelsea",
      answers: [
        { canonical: "آلوارو موراتا", aliases: ["Alvaro Morata"] },
        { canonical: "جانلوکا ویالی", aliases: ["Gianluca Vialli"] },
        { canonical: "گونسالو هیگواین", aliases: ["Gonzalo Higuain"] },
      ],
    },
    {
      a: "juventus",
      b: "man-utd",
      answers: [
        { canonical: "پل پوگبا", aliases: ["Paul Pogba"] },
        { canonical: "کریستیانو رونالدو", aliases: ["Cristiano Ronaldo"] },
        { canonical: "پاتریس اورا", aliases: ["Patrice Evra"] },
      ],
    },
    {
      a: "arsenal",
      b: "barcelona",
      answers: [
        { canonical: "تیری آنری", aliases: ["Thierry Henry", "آنری"] },
        { canonical: "سسک فابرگاس", aliases: ["Cesc Fabregas"] },
        { canonical: "الکساندر هلب", aliases: ["Alexander Hleb"] },
      ],
    },
    {
      a: "arsenal",
      b: "chelsea",
      answers: [
        { canonical: "ویلیام گالاس", aliases: ["William Gallas"] },
        { canonical: "اشلی کول", aliases: ["Ashley Cole"] },
        { canonical: "امانوئل پتی", aliases: ["Emmanuel Petit"] },
      ],
    },
    {
      a: "arsenal",
      b: "man-utd",
      answers: [
        { canonical: "رابین فن پرسی", aliases: ["Robin van Persie"] },
        { canonical: "الکسیس سانچز", aliases: ["Alexis Sanchez"] },
        { canonical: "هنریک لارسون", aliases: ["Henrik Larsson"] },
      ],
    },
    {
      a: "arsenal",
      b: "milan",
      answers: [
        { canonical: "پاتریک ویرا", aliases: ["Patrick Vieira"] },
        { canonical: "امانوئل پتی", aliases: ["Emmanuel Petit"] },
        { canonical: "متیو فلامینی", aliases: ["Mathieu Flamini"] },
      ],
    },
    {
      a: "liverpool",
      b: "barcelona",
      answers: [
        { canonical: "لوئیس سوارز", aliases: ["Luis Suarez"] },
        { canonical: "فیلیپ کوتینیو", aliases: ["Philippe Coutinho"] },
        { canonical: "خاویر ماسچرانو", aliases: ["Javier Mascherano"] },
      ],
    },
    {
      a: "liverpool",
      b: "chelsea",
      answers: [
        { canonical: "فرناندو تورس", aliases: ["Fernando Torres"] },
        { canonical: "رائول میرلس", aliases: ["Raul Meireles"] },
        { canonical: "جو کول", aliases: ["Joe Cole"] },
      ],
    },
    {
      a: "liverpool",
      b: "man-utd",
      answers: [
        { canonical: "مایکل اوون", aliases: ["Michael Owen"] },
        { canonical: "پل اینس", aliases: ["Paul Ince"] },
        { canonical: "فیل چیسنال", aliases: ["Phil Chisnall"] },
      ],
    },
    {
      a: "inter",
      b: "barcelona",
      answers: [
        { canonical: "ساموئل اتوئو", aliases: ["Samuel Eto'o"] },
        { canonical: "زلاتان ابراهیموویچ", aliases: ["Zlatan Ibrahimovic"] },
        { canonical: "ماکسول", aliases: ["Maxwell"] },
      ],
    },
    {
      a: "inter",
      b: "chelsea",
      answers: [
        { canonical: "ساموئل اتوئو", aliases: ["Samuel Eto'o"] },
        { canonical: "روملو لوکاکو", aliases: ["Romelu Lukaku"] },
        { canonical: "ژائو میراندا", aliases: ["Miranda"] },
      ],
    },
    {
      a: "inter",
      b: "milan",
      answers: [
        { canonical: "آندره آ پیرلو", aliases: ["Andrea Pirlo"] },
        { canonical: "کلارنس سیدورف", aliases: ["Clarence Seedorf", "سیدورف"] },
        { canonical: "رونالدو نازاریو", aliases: ["Ronaldo Nazario"] },
      ],
    },
    {
      a: "psg",
      b: "barcelona",
      answers: [
        { canonical: "نیمار", aliases: ["Neymar"] },
        { canonical: "رونالدینیو", aliases: ["Ronaldinho"] },
        { canonical: "ماکسول", aliases: ["Maxwell"] },
      ],
    },
    {
      a: "psg",
      b: "chelsea",
      answers: [
        { canonical: "ادن آزار", aliases: ["Eden Hazard"] },
        { canonical: "داوید لوییز", aliases: ["David Luiz"] },
        { canonical: "نمانیا متیچ", aliases: ["Nemanja Matic"] },
      ],
    },
    {
      a: "psg",
      b: "man-utd",
      answers: [
        { canonical: "آنگل دی‌ماریا", aliases: ["Angel Di Maria", "دی ماریا"] },
        { canonical: "زلاتان ابراهیموویچ", aliases: ["Zlatan Ibrahimovic"] },
        { canonical: "دیوید بکهام", aliases: ["David Beckham", "دیوید بکام"] },
      ],
    },
    // Iran league pairs — Persepolis / Esteghlal / Sepahan × Tractor / Foolad / Zob Ahan
    {
      a: "persepolis",
      b: "tractor",
      answers: [
        { canonical: "مهدی طارمی", aliases: ["Mehdi Taremi"] },
        { canonical: "کمال کامیابی‌نیا", aliases: ["Kamal Kamyabinia"] },
        { canonical: "سوشا مکانی", aliases: ["Sosha Makani"] },
      ],
    },
    {
      a: "persepolis",
      b: "foolad",
      answers: [
        { canonical: "جلال حسینی", aliases: ["Jalal Hosseini"] },
        { canonical: "محسن مسلمان", aliases: ["Mohsen Mosalman"] },
        { canonical: "علی علیپور", aliases: ["Ali Alipour"] },
      ],
    },
    {
      a: "persepolis",
      b: "zobahan",
      answers: [
        { canonical: "محرم نویدکیا", aliases: ["Moharram Navidkia"] },
        { canonical: "حسین کعبی", aliases: ["Hossein Kaebi"] },
        { canonical: "اسماعیل شریفات", aliases: ["Esmaeil Sharifat"] },
      ],
    },
    {
      a: "esteghlal",
      b: "tractor",
      answers: [
        { canonical: "آندرانیک تیموریان", aliases: ["Andranik Teymourian"] },
        { canonical: "مهدی رحمتی", aliases: ["Mehdi Rahmati"] },
        { canonical: "فرهاد مجیدی", aliases: ["Farhad Majidi"] },
      ],
    },
    {
      a: "esteghlal",
      b: "foolad",
      answers: [
        { canonical: "پیروز قربانی", aliases: ["Pirouz Ghorbani"] },
        { canonical: "آرش برهانی", aliases: ["Arash Borhani"] },
        { canonical: "خسرو حیدری", aliases: ["Khosro Heydari"] },
      ],
    },
    {
      a: "esteghlal",
      b: "zobahan",
      answers: [
        { canonical: "جواد نکونام", aliases: ["Javad Nekounam"] },
        { canonical: "امیرحسین صادقی", aliases: ["Amirhossein Sadeghi"] },
        { canonical: "رضا عنایتی", aliases: ["Reza Enayati"] },
      ],
    },
    {
      a: "sepahan",
      b: "tractor",
      answers: [
        { canonical: "محرم نویدکیا", aliases: ["Moharram Navidkia"] },
        { canonical: "احسان حاج‌صفی", aliases: ["Ehsan Hajsafi"] },
        { canonical: "رسول نوری", aliases: ["Rasoul Nouri"] },
      ],
    },
    {
      a: "sepahan",
      b: "foolad",
      answers: [
        { canonical: "احسان حاج‌صفی", aliases: ["Ehsan Hajsafi"] },
        { canonical: "سید جلال حسینی", aliases: ["Jalal Hosseini"] },
        { canonical: "مهدی رجب‌زاده", aliases: ["Mehdi Rajabzadeh"] },
      ],
    },
    {
      a: "sepahan",
      b: "zobahan",
      answers: [
        { canonical: "محرم نویدکیا", aliases: ["Moharram Navidkia"] },
        { canonical: "رسول خطیبی", aliases: ["Rasoul Khatibi"] },
        { canonical: "مهدی رجب‌زاده", aliases: ["Mehdi Rajabzadeh"] },
      ],
    },
  ];

  for (const def of pairDefs) {
    const a = clubId.get(def.a)!;
    const b = clubId.get(def.b)!;
    const [clubLowId, clubHighId] = orderedClubIds(a, b);
    const pair = await prisma.ticTacToePair.upsert({
      where: { clubLowId_clubHighId: { clubLowId, clubHighId } },
      create: { clubLowId, clubHighId },
      update: {},
    });
    await prisma.ticTacToePairAnswer.deleteMany({ where: { pairId: pair.id } });
    const answers = def.answers
      .map((row) => compileAnswer(row.canonical, row.aliases ?? []))
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    await prisma.ticTacToePairAnswer.createMany({
      data: answers.map((ans) => ({
        pairId: pair.id,
        canonical: ans.canonical,
        normalized: ans.normalized,
        aliases: ans.aliases,
        lookupKeys: ans.lookupKeys,
      })),
    });
  }

  async function upsertBoard(opts: {
    key: string;
    titleFa: string;
    rowKeys: string[];
    colKeys: string[];
  }) {
    const rowClubIds = opts.rowKeys.map((k) => clubId.get(k)!);
    const colClubIds = opts.colKeys.map((k) => clubId.get(k)!);
    const rowLabels = opts.rowKeys.map((k) => clubDefs.find((c) => c.key === k)!.titleFa);
    const colLabels = opts.colKeys.map((k) => clubDefs.find((c) => c.key === k)!.titleFa);
    const board = await prisma.ticTacToe.upsert({
      where: { key: opts.key },
      create: {
        key: opts.key,
        titleFa: opts.titleFa,
        locale: "fa",
        isPublished: true,
        rowClubIds,
        colClubIds,
        rowLabels,
        colLabels,
      },
      update: {
        titleFa: opts.titleFa,
        locale: "fa",
        isPublished: true,
        rowClubIds,
        colClubIds,
        rowLabels,
        colLabels,
      },
    });
    const cells = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const [clubLowId, clubHighId] = orderedClubIds(rowClubIds[r]!, colClubIds[c]!);
        const pair = await prisma.ticTacToePair.findUnique({
          where: { clubLowId_clubHighId: { clubLowId, clubHighId } },
          include: { answers: true },
        });
        cells.push(
          (pair?.answers ?? []).map((a) => ({
            canonical: a.canonical,
            normalized: a.normalized,
            aliases: a.aliases,
            lookupKeys: a.lookupKeys,
          })),
        );
      }
    }
    await writeBoardSnapshot(board.id, cells);
  }

  await upsertBoard({
    key: "sample-club-grid",
    titleFa: "اروپا · کلاسیک",
    rowKeys: ["barcelona", "real-madrid", "juventus"],
    colKeys: ["milan", "chelsea", "man-utd"],
  });
  await upsertBoard({
    key: "sample-europe-2",
    titleFa: "اروپا · آرسنال و لیورپول",
    rowKeys: ["arsenal", "liverpool", "psg"],
    colKeys: ["barcelona", "chelsea", "man-utd"],
  });
  await upsertBoard({
    key: "sample-iran-league",
    titleFa: "لیگ ایران",
    rowKeys: ["persepolis", "esteghlal", "sepahan"],
    colKeys: ["tractor", "foolad", "zobahan"],
  });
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
    ...loadJson<QRow[]>("questions-tactical.json"),
    ...loadJson<QRow[]>("club-questions.json"),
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
    const kind = CategoryKind[c.kind ?? "THEME"];
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      create: {
        slug: c.slug,
        titleFa: c.titleFa,
        titleEn: c.titleEn,
        scope: ContentScope[c.scope],
        kind,
        allowedLocales: c.allowedLocales,
        sortOrder: c.sortOrder,
        isActive: true,
      },
      update: {
        titleFa: c.titleFa,
        titleEn: c.titleEn,
        scope: ContentScope[c.scope],
        kind,
        allowedLocales: c.allowedLocales,
        sortOrder: c.sortOrder,
        isActive: true,
      },
    });
    catIdBySlug.set(c.slug, row.id);
  }

  await upsertQuestions(questions, catIdBySlug, QuestionTemplate.CLASSIC_MCQ);

  // Classic sample floors (content-matrix.json) — multi-tag counts once per category.
  type Matrix = {
    minPerCategory: number;
    categories: string[];
  };
  const matrix = loadJson<Matrix>("content-matrix.json");
  const shortfalls: Record<string, number> = {};
  for (const slug of matrix.categories) {
    const n = await prisma.questionCategory.count({
      where: {
        category: { slug },
        question: { isPublished: true, template: "CLASSIC_MCQ" },
      },
    });
    if (n < matrix.minPerCategory) {
      shortfalls[slug] = matrix.minPerCategory - n;
    }
  }
  if (Object.keys(shortfalls).length) {
    throw new Error(
      `Classic content matrix shortfall (need ≥${matrix.minPerCategory}): ${JSON.stringify(shortfalls)}`,
    );
  }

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
      code: "daily_mystery_1",
      titleFa: "یک «من کی هستم؟» کامل کن",
      period: "daily",
      metric: "mystery_match",
      metricValue: 0,
      target: 1,
      xpReward: 70,
      coinReward: 22,
      moneyReward: 180,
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
    {
      code: "daily_tactical_1",
      titleFa: "یک دوئل تاکتیک کامل کن",
      period: "daily",
      metric: "tactical_match",
      metricValue: 0,
      target: 1,
      xpReward: 90,
      coinReward: 28,
      moneyReward: 220,
    },
    {
      code: "daily_category_correct_8",
      titleFa: "۸ پاسخ صحیح در دسته‌ها بزن",
      period: "daily",
      metric: "category_correct",
      metricValue: 0,
      target: 8,
      xpReward: 40,
      coinReward: 12,
      moneyReward: 100,
    },
    {
      code: "daily_cat_correct_world_cup_3",
      titleFa: "۳ پاسخ صحیح در جام جهانی",
      period: "daily",
      metric: "category_correct:world-cup",
      metricValue: 0,
      target: 3,
      xpReward: 55,
      coinReward: 16,
      moneyReward: 130,
    },
    {
      code: "daily_cat_correct_iran_3",
      titleFa: "۳ پاسخ صحیح در فوتبال ایران",
      period: "daily",
      metric: "category_correct:iran",
      metricValue: 0,
      target: 3,
      xpReward: 55,
      coinReward: 16,
      moneyReward: 130,
    },
    {
      code: "weekly_tactical_3",
      titleFa: "۳ دوئل تاکتیک این هفته",
      period: "weekly",
      metric: "tactical_match",
      metricValue: 0,
      target: 3,
      xpReward: 240,
      coinReward: 75,
      moneyReward: 600,
    },
    {
      code: "weekly_category_correct_20",
      titleFa: "۲۰ پاسخ صحیح دسته‌ای این هفته",
      period: "weekly",
      metric: "category_correct",
      metricValue: 0,
      target: 20,
      xpReward: 220,
      coinReward: 70,
      moneyReward: 550,
    },
    {
      code: "weekly_category_round_wins_5",
      titleFa: "۵ گل راند تاکتیک بزن",
      period: "weekly",
      metric: "category_round_win",
      metricValue: 0,
      target: 5,
      xpReward: 260,
      coinReward: 80,
      moneyReward: 650,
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
  await seedSampleGrid();
  await seedMysteryPlayer();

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
    footballers: await prisma.footballer.count(),
    mysteryPuzzles: await prisma.mysteryPuzzle.count({ where: { isPublished: true } }),
  });
}

async function seedMysteryPlayer() {
  type FbRow = {
    key: string;
    nameFa: string;
    nameEn?: string;
    aliases?: string[];
    nationalityFa?: string;
    positionFa?: string;
    blurbFa?: string;
  };
  type PzRow = {
    key: string;
    footballerKey: string;
    categorySlug: string;
    difficulty: keyof typeof QuestionDifficulty;
    titleFa?: string;
    clues: unknown;
  };
  const packs = [
    loadJson<{ footballers: FbRow[]; puzzles: PzRow[] }>("mystery.json"),
    loadJson<{ footballers: FbRow[]; puzzles: PzRow[] }>("mystery-batch2.json"),
  ];
  const idByKey = new Map<string, string>();

  for (const pack of packs) {
    for (const fb of pack.footballers) {
      if (!fb.key || !fb.nameFa?.trim()) continue;
      const aliases = fb.aliases ?? [];
      const lookupKeys = buildFootballerLookupKeys({
        nameFa: fb.nameFa,
        nameEn: fb.nameEn,
        aliases,
      });
      const row = await prisma.footballer.upsert({
        where: { key: fb.key },
        create: {
          key: fb.key,
          nameFa: fb.nameFa,
          nameEn: fb.nameEn ?? null,
          aliases,
          lookupKeys,
          nationalityFa: fb.nationalityFa ?? null,
          positionFa: fb.positionFa ?? null,
          blurbFa: fb.blurbFa ?? null,
          isActive: true,
        },
        update: {
          nameFa: fb.nameFa,
          nameEn: fb.nameEn ?? null,
          aliases,
          lookupKeys,
          nationalityFa: fb.nationalityFa ?? null,
          positionFa: fb.positionFa ?? null,
          blurbFa: fb.blurbFa ?? null,
          isActive: true,
        },
      });
      idByKey.set(fb.key, row.id);
    }
  }

  for (const pack of packs) {
    for (const pz of pack.puzzles) {
      const footballerId = idByKey.get(pz.footballerKey);
      if (!footballerId) {
        throw new Error(`Mystery puzzle ${pz.key}: unknown footballer ${pz.footballerKey}`);
      }
      const parsed = parseClues(pz.clues);
      if (!parsed.ok) {
        throw new Error(`Mystery puzzle ${pz.key}: ${parsed.error}`);
      }
      await prisma.mysteryPuzzle.upsert({
        where: { key: pz.key },
        create: {
          key: pz.key,
          footballerId,
          titleFa: pz.titleFa ?? null,
          categorySlug: pz.categorySlug,
          difficulty: QuestionDifficulty[pz.difficulty],
          clues: parsed.clues,
          status: "PUBLISHED",
          isPublished: true,
          version: 1,
          locale: "fa",
        },
        update: {
          footballerId,
          titleFa: pz.titleFa ?? null,
          categorySlug: pz.categorySlug,
          difficulty: QuestionDifficulty[pz.difficulty],
          clues: parsed.clues,
          status: "PUBLISHED",
          isPublished: true,
          locale: "fa",
        },
      });
    }
  }
}

const entry = process.argv.includes("--grid-only") ? seedSampleGrid() : main();
entry
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
