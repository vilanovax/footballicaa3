import { prisma } from "@/lib/db";
import { compileAnswer, normalizePlayerName, type CellDraft, type CompiledAnswer } from "@/lib/grid/names";

export const PAIR_MIN_ANSWERS = 3;

export function orderedClubIds(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function slugifyClubKey(titleFa: string) {
  const base = titleFa
    .trim()
    .toLowerCase()
    .replace(/[\u200c\u200d]/g, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9\u0600-\u06ff-]+/gi, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return base || `club-${Date.now().toString(36)}`;
}

export function parseAnswerLines(block: string): CellDraft[] {
  return block
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [canonical, ...aliases] = line.split("|").map((part) => part.trim());
      return { canonical: canonical ?? "", aliases: aliases.filter(Boolean) };
    });
}

export function answersToText(answers: { canonical: string; aliases: string[] }[]) {
  return answers
    .filter((a) => a.canonical.trim())
    .map((a) => [a.canonical, ...a.aliases].filter(Boolean).join(" | "))
    .join("\n");
}

export function compileAnswerList(
  drafts: CellDraft[],
): { ok: true; answers: CompiledAnswer[] } | { ok: false; error: string } {
  const answers: CompiledAnswer[] = [];
  const seen = new Set<string>();
  for (const row of drafts) {
    const answer = compileAnswer(row.canonical ?? "", row.aliases ?? []);
    if (!answer) continue;
    if (seen.has(answer.normalized) || answer.lookupKeys.some((k) => seen.has(k))) {
      return { ok: false, error: `نام «${answer.canonical}» یا جایگزینش تکراری است` };
    }
    for (const key of answer.lookupKeys) seen.add(key);
    answers.push(answer);
  }
  return { ok: true, answers };
}

export async function findPairByClubs(clubAId: string, clubBId: string) {
  if (clubAId === clubBId) return null;
  const [clubLowId, clubHighId] = orderedClubIds(clubAId, clubBId);
  return prisma.ticTacToePair.findUnique({
    where: { clubLowId_clubHighId: { clubLowId, clubHighId } },
    include: {
      clubLow: true,
      clubHigh: true,
      answers: { orderBy: { canonical: "asc" } },
    },
  });
}

export async function resolveBoardCells(rowClubIds: string[], colClubIds: string[]) {
  if (rowClubIds.length !== 3 || colClubIds.length !== 3) {
    return { ok: false as const, error: "سه باشگاه ردیف و سه باشگاه ستون لازم است" };
  }
  if (new Set([...rowClubIds, ...colClubIds]).size !== 6) {
    return { ok: false as const, error: "هر شش باشگاه باید متمایز باشند" };
  }

  const clubs = await prisma.ticTacToeClub.findMany({
    where: { id: { in: [...rowClubIds, ...colClubIds] } },
  });
  const byId = new Map(clubs.map((c) => [c.id, c]));
  for (const id of [...rowClubIds, ...colClubIds]) {
    if (!byId.has(id)) return { ok: false as const, error: "یکی از باشگاه‌ها پیدا نشد" };
  }

  const cells: CompiledAnswer[][] = [];
  const counts: number[] = [];
  let publishError: string | null = null;

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const pair = await findPairByClubs(rowClubIds[r]!, colClubIds[c]!);
      const answers = (pair?.answers ?? []).map((a) => ({
        canonical: a.canonical,
        normalized: a.normalized,
        aliases: a.aliases,
        lookupKeys: a.lookupKeys,
      }));
      counts.push(answers.length);
      if (!publishError && answers.length < PAIR_MIN_ANSWERS) {
        const row = byId.get(rowClubIds[r]!)!.titleFa;
        const col = byId.get(colClubIds[c]!)!.titleFa;
        publishError = `${row} × ${col}: حداقل ${PAIR_MIN_ANSWERS} فوتبالیست لازم است (الان ${answers.length})`;
      }
      cells.push(answers);
    }
  }

  return {
    ok: true as const,
    rowLabels: rowClubIds.map((id) => byId.get(id)!.titleFa),
    colLabels: colClubIds.map((id) => byId.get(id)!.titleFa),
    cells,
    counts,
    publishError,
  };
}

export async function writeBoardSnapshot(
  boardId: string,
  cells: CompiledAnswer[][],
) {
  await prisma.ticTacToeCell.deleteMany({ where: { boardId } });
  for (let index = 0; index < 9; index++) {
    await prisma.ticTacToeCell.create({
      data: {
        boardId,
        index,
        answers: {
          create: cells[index]!.map((a) => ({
            canonical: a.canonical,
            normalized: a.normalized,
            aliases: a.aliases,
            lookupKeys: a.lookupKeys,
          })),
        },
      },
    });
  }
}

export function nameMatchesAnswer(raw: string, lookupKeys: string[]) {
  return lookupKeys.includes(normalizePlayerName(raw));
}
