import { prisma } from "@/lib/db";
import { POPULAR_FAVORITE_TEAMS } from "@/lib/onboarding-constants";

export const FAVORITE_TEAM_MAX = 10;

export type FavoriteTeamOption = {
  slug: string;
  titleFa: string;
};

const DEFAULT_PICKS = POPULAR_FAVORITE_TEAMS.map((team, index) => ({
  id: `ftp_seed_${team.slug}`,
  slug: team.slug,
  titleFa: team.titleFa,
  sortOrder: (index + 1) * 10,
}));

export function sanitizeFavoriteSlug(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, 64);
}

export function uniqueFavoriteSlugs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const slug = sanitizeFavoriteSlug(item);
    if (!slug || out.includes(slug)) continue;
    out.push(slug);
    if (out.length >= FAVORITE_TEAM_MAX) break;
  }
  return out;
}

/** Seed the current popular list once, so a fresh DB still has a picker. */
export async function ensureFavoriteTeamCatalog() {
  const count = await prisma.favoriteTeamPick.count();
  if (count > 0) return;
  await prisma.favoriteTeamPick.createMany({
    data: DEFAULT_PICKS.map((row) => ({
      ...row,
      isActive: true,
    })),
    skipDuplicates: true,
  });
}

export async function listActiveFavoriteTeams(): Promise<FavoriteTeamOption[]> {
  await ensureFavoriteTeamCatalog();
  const rows = await prisma.favoriteTeamPick.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { titleFa: "asc" }],
    select: { slug: true, titleFa: true },
  });
  if (rows.length > 0) return rows;
  const total = await prisma.favoriteTeamPick.count();
  if (total > 0) return [];
  return POPULAR_FAVORITE_TEAMS.map((team) => ({
    slug: team.slug,
    titleFa: team.titleFa,
  }));
}

export async function resolveFavoriteTeamTitles(slugs: string[]) {
  if (slugs.length === 0) return [] as FavoriteTeamOption[];
  await ensureFavoriteTeamCatalog();
  const rows = await prisma.favoriteTeamPick.findMany({
    where: { slug: { in: slugs } },
    select: { slug: true, titleFa: true },
  });
  const bySlug = new Map(rows.map((row) => [row.slug, row.titleFa]));
  for (const team of POPULAR_FAVORITE_TEAMS) {
    if (!bySlug.has(team.slug)) bySlug.set(team.slug, team.titleFa);
  }
  return slugs
    .map((slug) => {
      const titleFa = bySlug.get(slug);
      return titleFa ? { slug, titleFa } : null;
    })
    .filter((row): row is FavoriteTeamOption => Boolean(row));
}

export async function assertFavoriteSlugsAllowed(slugs: string[]) {
  if (slugs.length === 0) return { ok: true as const, slugs };
  await ensureFavoriteTeamCatalog();
  const active = await prisma.favoriteTeamPick.findMany({
    where: { slug: { in: slugs }, isActive: true },
    select: { slug: true },
  });
  const allowed = new Set(active.map((row) => row.slug));
  // Keep previously curated slugs valid even if the catalog row is missing.
  for (const team of POPULAR_FAVORITE_TEAMS) allowed.add(team.slug);
  const clubs = await prisma.category.findMany({
    where: { slug: { in: slugs }, kind: "CLUB", isActive: true },
    select: { slug: true },
  });
  for (const club of clubs) allowed.add(club.slug);

  const invalid = slugs.filter((slug) => !allowed.has(slug));
  if (invalid.length > 0) {
    return { ok: false as const, error: "باشگاه نامعتبر" };
  }
  return { ok: true as const, slugs };
}

export function favoriteSlugsFromUser(user: {
  favoriteClubSlug?: string | null;
  favoriteClubSlugs?: string[] | null;
}) {
  const many = uniqueFavoriteSlugs(user.favoriteClubSlugs ?? []);
  if (many.length > 0) return many;
  const one = user.favoriteClubSlug ? sanitizeFavoriteSlug(user.favoriteClubSlug) : "";
  return one ? [one] : [];
}
