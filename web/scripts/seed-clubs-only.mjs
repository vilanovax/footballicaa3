import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  PrismaClient,
  CategoryKind,
  ContentScope,
  QuestionDifficulty,
  QuestionTemplate,
} from "@prisma/client";

const __dirname = dirname(fileURLToPath(import.meta.url));
const seedDir = join(__dirname, "../prisma/seed");
const prisma = new PrismaClient();

async function main() {
  const cats = JSON.parse(readFileSync(join(seedDir, "categories.json"), "utf8"));
  const qs = JSON.parse(readFileSync(join(seedDir, "club-questions.json"), "utf8"));

  for (const c of cats.filter((x) => x.kind === "CLUB")) {
    await prisma.category.upsert({
      where: { slug: c.slug },
      create: {
        slug: c.slug,
        titleFa: c.titleFa,
        titleEn: c.titleEn,
        scope: ContentScope[c.scope],
        kind: CategoryKind.CLUB,
        allowedLocales: c.allowedLocales,
        sortOrder: c.sortOrder,
        isActive: true,
      },
      update: {
        titleFa: c.titleFa,
        titleEn: c.titleEn,
        scope: ContentScope[c.scope],
        kind: CategoryKind.CLUB,
        allowedLocales: c.allowedLocales,
        sortOrder: c.sortOrder,
        isActive: true,
      },
    });
  }

  const clubRows = await prisma.category.findMany({
    where: { kind: "CLUB" },
    select: { id: true, slug: true },
  });
  const catId = Object.fromEntries(clubRows.map((c) => [c.slug, c.id]));

  let n = 0;
  for (const q of qs) {
    const row = await prisma.question.upsert({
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
        template: QuestionTemplate.CLASSIC_MCQ,
        locale: q.locale,
        isPublished: true,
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
    for (const slug of q.categories) {
      let id = catId[slug];
      if (!id) {
        const hit = await prisma.category.findUnique({ where: { slug } });
        id = hit?.id;
      }
      if (!id) continue;
      await prisma.questionCategory.upsert({
        where: {
          questionId_categoryId: { questionId: row.id, categoryId: id },
        },
        create: { questionId: row.id, categoryId: id },
        update: {},
      });
    }
    n += 1;
  }

  const pools = await prisma.questionCategory.groupBy({
    by: ["categoryId"],
    where: {
      category: { kind: "CLUB" },
      question: { isPublished: true, template: "CLASSIC_MCQ" },
    },
    _count: { _all: true },
  });
  const map = Object.fromEntries(clubRows.map((c) => [c.id, c.slug]));
  console.log(
    "upserted",
    n,
    "pools",
    Object.fromEntries(pools.map((p) => [map[p.categoryId], p._count._all])),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
