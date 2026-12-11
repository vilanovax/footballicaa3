import {
  BASE_SCORES,
  MYSTERY_CLUE_COUNT,
  MYSTERY_CLUE_TYPES,
  MYSTERY_CLUE_TYPE_LABELS,
  type MysteryClue,
  type MysteryClueType,
} from "./types";

export function isMysteryClueType(v: unknown): v is MysteryClueType {
  return typeof v === "string" && (MYSTERY_CLUE_TYPES as readonly string[]).includes(v);
}

export function parseClues(raw: unknown):
  | { ok: true; clues: MysteryClue[] }
  | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length !== MYSTERY_CLUE_COUNT) {
    return { ok: false, error: `معما باید دقیقاً ${MYSTERY_CLUE_COUNT} سرنخ داشته باشد` };
  }

  const clues: MysteryClue[] = [];
  for (let i = 0; i < MYSTERY_CLUE_COUNT; i++) {
    const row = raw[i] as Record<string, unknown> | null;
    if (!row || typeof row !== "object") {
      return { ok: false, error: `سرنخ ${i + 1} نامعتبر است` };
    }
    const textFa = typeof row.textFa === "string" ? row.textFa.trim() : "";
    if (!textFa) {
      return { ok: false, error: `متن سرنخ ${i + 1} خالی است` };
    }
    const typeRaw = row.type;
    if (!isMysteryClueType(typeRaw)) {
      return {
        ok: false,
        error: `نوع سرنخ ${i + 1} نامعتبر است (مثلاً award برای آقای گل / بیشترین پاس گل)`,
      };
    }
    const order =
      typeof row.order === "number" && Number.isFinite(row.order) ? Math.floor(row.order) : i + 1;
    const baseScore =
      typeof row.baseScore === "number" && Number.isFinite(row.baseScore)
        ? Math.floor(row.baseScore)
        : (BASE_SCORES[i] ?? 20);

    clues.push({
      order,
      type: typeRaw,
      textFa,
      baseScore,
    });
  }

  clues.sort((a, b) => a.order - b.order);
  for (let i = 0; i < clues.length; i++) {
    clues[i]!.order = i + 1;
    clues[i]!.baseScore = BASE_SCORES[i] ?? clues[i]!.baseScore;
  }

  return { ok: true, clues };
}

export function emptyClueDrafts(): MysteryClue[] {
  return BASE_SCORES.map((baseScore, i) => ({
    order: i + 1,
    type: (i === 0
      ? "nationality"
      : i === 1
        ? "position"
        : i === 2
          ? "clubs"
          : i === 3
            ? "award"
            : "nickname") as MysteryClueType,
    textFa: "",
    baseScore,
  }));
}

export function clueTypeLabel(type: MysteryClueType): string {
  return MYSTERY_CLUE_TYPE_LABELS[type];
}
