/**
 * Lightweight sync: upsert categories + rebuild Classic category links from seed JSON.
 * Use when full `npm run db:seed` is too heavy / flaky on remote Postgres.
 */
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { ContentScope, PrismaClient } from "@prisma/client";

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
      if (!/P1001|P1017|Can't reach|closed the connection|ECONNRESET|ETIMEDOUT/i.test(msg) || i === attempts) {
        throw e;
      }
      const wait = 800 * i * i;
      console.warn(`retry ${label} (${i}/${attempts}) ${wait}ms`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw last;
}

async function main() {
  const cats = load("categories.json");
  const matrix = load("content-matrix.json");
  const questions = [
    ...load("questions.json"),
    ...load("questions-extra.json"),
    ...load("questions-extra-2.json"),
  ];
  const byKey = new Map();
  for (const q of questions) byKey.set(q.key, q.categories);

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

  const dbQs = await withRetry("load-questions", () =>
    prisma.question.findMany({
      where: { key: { in: [...byKey.keys()] }, template: "CLASSIC_MCQ" },
      select: { id: true, key: true },
    }),
  );
  console.log(`sync links for ${dbQs.length} classic rows`);

  const linkRows = [];
  const ids = [];
  for (const q of dbQs) {
    ids.push(q.id);
    for (const slug of byKey.get(q.key) || []) {
      const cid = catId.get(slug);
      if (cid) linkRows.push({ questionId: q.id, categoryId: cid });
    }
  }

  const chunk = 300;
  for (let i = 0; i < ids.length; i += chunk) {
    const slice = ids.slice(i, i + chunk);
    await withRetry(`del:${i}`, () =>
      prisma.questionCategory.deleteMany({ where: { questionId: { in: slice } } }),
    );
  }
  for (let i = 0; i < linkRows.length; i += chunk) {
    await withRetry(`ins:${i}`, () =>
      prisma.questionCategory.createMany({
        data: linkRows.slice(i, i + chunk),
        skipDuplicates: true,
      }),
    );
    console.log(`  links ${Math.min(i + chunk, linkRows.length)}/${linkRows.length}`);
  }

  const rows = await withRetry("matrix-count", () =>
    prisma.$queryRaw`
      SELECT c.slug, COUNT(*)::int AS n
      FROM "QuestionCategory" qc
      JOIN "Category" c ON c.id = qc."categoryId"
      JOIN "Question" q ON q.id = qc."questionId"
      WHERE q."isPublished" = true AND q.template = 'CLASSIC_MCQ'
      GROUP BY c.slug ORDER BY c.slug`,
  );
  const map = Object.fromEntries(rows.map((r) => [r.slug, r.n]));
  const short = matrix.categories.filter((s) => (map[s] || 0) < matrix.minPerCategory);
  console.log("matrix", map);
  if (short.length) {
    console.error("short", short);
    process.exitCode = 1;
  } else {
    console.log("content matrix OK (≥", matrix.minPerCategory, "per category)");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
