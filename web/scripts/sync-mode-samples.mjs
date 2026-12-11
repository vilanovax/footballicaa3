/**
 * Upsert Career / Higher / Missing / Visual (+ optional Classic pad keys) from seed JSON.
 */
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  ContentScope,
  Prisma,
  PrismaClient,
  QuestionDifficulty,
  QuestionTemplate,
} from "@prisma/client";

const __dirname = dirname(fileURLToPath(import.meta.url));
const seedDir = join(__dirname, "../prisma/seed");
const prisma = new PrismaClient();

function load(name) {
  return JSON.parse(readFileSync(join(seedDir, name), "utf8"));
}

async function withRetry(label, fn, attempts = 5) {
  let last;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      const msg = e instanceof Error ? e.message : String(e);
      if (
        !/P1001|P1017|Can't reach|closed the connection|ECONNRESET|ETIMEDOUT/i.test(msg) ||
        i === attempts
      ) {
        throw e;
      }
      const wait = 700 * i * i;
      console.warn(`retry ${label} (${i}/${attempts}) ${wait}ms`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw last;
}

async function upsertPack(rows, defaultTemplate, catId) {
  let n = 0;
  for (const q of rows) {
    const missing = (q.categories || []).filter((s) => !catId.has(s));
    if (missing.length) throw new Error(`${q.key}: unknown cats ${missing.join(",")}`);
    const tpl = q.template ? QuestionTemplate[q.template] : defaultTemplate;
    const question = await withRetry(`q:${q.key}`, () =>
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
          locale: q.locale || "fa",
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
          locale: q.locale || "fa",
        },
      }),
    );
    await withRetry(`clr:${q.key}`, () =>
      prisma.questionCategory.deleteMany({ where: { questionId: question.id } }),
    );
    await withRetry(`lnk:${q.key}`, () =>
      prisma.questionCategory.createMany({
        data: q.categories.map((slug) => ({
          questionId: question.id,
          categoryId: catId.get(slug),
        })),
        skipDuplicates: true,
      }),
    );
    n += 1;
    if (n % 20 === 0) console.log(`  … ${defaultTemplate} ${n}/${rows.length}`);
  }
  console.log(`done ${defaultTemplate}: ${n}`);
}

async function main() {
  const cats = load("categories.json");
  const catId = new Map();
  for (const c of cats) {
    const row = await withRetry(`cat:${c.slug}`, () =>
      prisma.category.upsert({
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
      }),
    );
    catId.set(c.slug, row.id);
  }

  await upsertPack(load("career.json"), QuestionTemplate.CAREER_PATH, catId);
  await upsertPack(load("higher.json"), QuestionTemplate.HIGHER_LOWER, catId);
  await upsertPack(load("missing-xi.json"), QuestionTemplate.MISSING_XI, catId);
  await upsertPack(load("kit.json"), QuestionTemplate.VISUAL_ASSET, catId);
  await upsertPack(load("logo.json"), QuestionTemplate.VISUAL_ASSET, catId);
  await upsertPack(load("silhouette.json"), QuestionTemplate.VISUAL_ASSET, catId);
  await upsertPack(load("stadium.json"), QuestionTemplate.VISUAL_ASSET, catId);

  // Classic pad only: keys starting with derby-/bl-/gk-/award-/tm- from questions.json
  const classic = load("questions.json").filter((q) =>
    /^(derby-|bl-|gk-|award-|tm-)/.test(q.key),
  );
  await upsertPack(classic, QuestionTemplate.CLASSIC_MCQ, catId);

  const counts = await prisma.$queryRaw`
    SELECT template::text AS template,
           COALESCE(payload->>'kind','') AS kind,
           COUNT(*)::int AS n
    FROM "Question"
    WHERE "isPublished" = true
    GROUP BY 1, 2
    ORDER BY 1, 2`;
  console.log("published counts", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
