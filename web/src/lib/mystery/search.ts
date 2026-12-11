import { normalizePlayerName, compileAnswer } from "@/lib/grid/names";

export { normalizePlayerName };

export function buildFootballerLookupKeys(opts: {
  nameFa: string;
  nameEn?: string | null;
  aliases?: string[];
}): string[] {
  const aliases = [
    ...(opts.aliases ?? []),
    ...(opts.nameEn?.trim() ? [opts.nameEn.trim()] : []),
  ];
  const compiled = compileAnswer(opts.nameFa, aliases);
  return compiled?.lookupKeys ?? [];
}

export type FootballerSearchHit = {
  id: string;
  nameFa: string;
  nameEn: string | null;
  nationalityFa: string | null;
  positionFa: string | null;
};

/** Rank name matches; requires ≥2 chars after normalize. */
export function rankFootballerHits(
  query: string,
  rows: {
    id: string;
    nameFa: string;
    nameEn: string | null;
    nationalityFa: string | null;
    positionFa: string | null;
    lookupKeys: string[];
  }[],
  limit = 12,
): FootballerSearchHit[] {
  const q = normalizePlayerName(query);
  if (q.length < 2) return [];

  const scored: { row: (typeof rows)[number]; score: number }[] = [];
  for (const row of rows) {
    let best = 0;
    for (const key of row.lookupKeys) {
      if (key === q) best = Math.max(best, 100);
      else if (key.startsWith(q)) best = Math.max(best, 80 - Math.min(20, key.length - q.length));
      else if (key.includes(q)) best = Math.max(best, 40);
    }
    const fa = normalizePlayerName(row.nameFa);
    const en = normalizePlayerName(row.nameEn ?? "");
    if (fa === q || en === q) best = Math.max(best, 100);
    else if (fa.startsWith(q) || en.startsWith(q)) best = Math.max(best, 75);
    else if (fa.includes(q) || en.includes(q)) best = Math.max(best, 35);
    if (best > 0) scored.push({ row, score: best });
  }

  scored.sort((a, b) => b.score - a.score || a.row.nameFa.localeCompare(b.row.nameFa, "fa"));
  return scored.slice(0, limit).map(({ row }) => ({
    id: row.id,
    nameFa: row.nameFa,
    nameEn: row.nameEn,
    nationalityFa: row.nationalityFa,
    positionFa: row.positionFa,
  }));
}

export function footballerMatchesId(
  footballer: { id: string; lookupKeys: string[] },
  guessPlayerId: string,
): boolean {
  return footballer.id === guessPlayerId;
}
