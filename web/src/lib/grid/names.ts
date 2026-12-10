/** Fold Arabic/Persian spellings and spacing so aliases hit one key. */

export function normalizePlayerName(raw: string): string {
  return raw
    .replace(/[\u200c\u200d\u200e\u200f\s]+/g, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .trim()
    .toLowerCase();
}

export type CompiledAnswer = {
  canonical: string;
  normalized: string;
  aliases: string[];
  lookupKeys: string[];
};

export function compileAnswer(canonical: string, aliases: string[]): CompiledAnswer | null {
  const name = canonical.trim();
  const extra = aliases.map((a) => a.trim()).filter(Boolean);
  const normalized = normalizePlayerName(name);
  if (!name || !normalized) return null;
  const lookupKeys = [...new Set([name, ...extra].map(normalizePlayerName).filter(Boolean))];
  return { canonical: name, normalized, aliases: extra, lookupKeys };
}

export type CellDraft = { canonical: string; aliases: string[] };

export type BoardDraft = {
  rowLabels: string[];
  colLabels: string[];
  cells: CellDraft[][];
};

export function validateBoardDraft(
  draft: BoardDraft,
):
  | { ok: true; rowLabels: string[]; colLabels: string[]; cells: CompiledAnswer[][]; publishError: string | null }
  | { ok: false; error: string } {
  const rowLabels = (draft.rowLabels ?? []).map((s) => s.trim());
  const colLabels = (draft.colLabels ?? []).map((s) => s.trim());
  if (rowLabels.length !== 3 || colLabels.length !== 3) {
    return { ok: false, error: "جدول باید سه ردیف و سه ستون داشته باشد" };
  }
  if (!Array.isArray(draft.cells) || draft.cells.length !== 9) {
    return { ok: false, error: "جدول باید دقیقاً ۹ خانه داشته باشد" };
  }

  let publishError: string | null = null;
  const labelKeys = [...rowLabels, ...colLabels].map(normalizePlayerName);
  if (rowLabels.some((s) => !s) || colLabels.some((s) => !s) || labelKeys.some((k) => !k)) {
    publishError = "برچسب ردیف و ستون نباید خالی باشد";
  } else if (new Set(labelKeys).size !== 6) {
    publishError = "برچسب ردیف‌ها و ستون‌ها باید هر شش تا متمایز باشند";
  }

  const cells: CompiledAnswer[][] = [];
  for (let i = 0; i < 9; i++) {
    const raw = draft.cells[i] ?? [];
    const compiled: CompiledAnswer[] = [];
    const seen = new Set<string>();
    for (const row of raw) {
      const answer = compileAnswer(row.canonical ?? "", row.aliases ?? []);
      if (!answer) continue;
      if (seen.has(answer.normalized) || answer.lookupKeys.some((k) => seen.has(k))) {
        return { ok: false, error: `خانه ${i + 1}: نام «${answer.canonical}» یا جایگزینش تکراری است` };
      }
      for (const key of answer.lookupKeys) seen.add(key);
      compiled.push(answer);
    }
    if (!publishError && compiled.length < 3) {
      publishError = `خانه ${i + 1} حداقل سه فوتبالیست متمایز می‌خواهد (الان ${compiled.length})`;
    }
    cells.push(compiled);
  }

  return { ok: true, rowLabels, colLabels, cells, publishError };
}

export const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

export function seatHasLine(owners: number[], seat: number): boolean {
  return WIN_LINES.some((line) => line.every((i) => owners[i] === seat));
}

export function boardIsFull(owners: number[]): boolean {
  return owners.length === 9 && owners.every((o) => o === 0 || o === 1);
}

/** One captured cell is worth one classic correct answer. */
export const GRID_GOAL_POINTS = 100;
export const GRID_DRY_LIMIT = 4;

export function asOwners(value: unknown): number[] {
  if (!Array.isArray(value) || value.length !== 9) return Array(9).fill(-1);
  return value.map((n) => (n === 0 || n === 1 ? n : -1));
}

export function asNames(value: unknown): string[] {
  if (!Array.isArray(value) || value.length !== 9) return Array(9).fill("");
  return value.map((n) => (typeof n === "string" ? n : ""));
}
