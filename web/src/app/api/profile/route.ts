import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { isValidAvatarKey } from "@/lib/avatars";
import { listPlayerClubBadges } from "@/lib/club-path";
import { prisma } from "@/lib/db";
import { leagueFromRating } from "@/lib/league";
import { isPlaceholderDisplayName, maskPhone } from "@/lib/phone-mask";
import { DEFAULT_XP_PER_LEVEL, xpToNextLevel } from "@/lib/vault";
import { getGameConfig } from "@/lib/game-config";
import {
  assertFavoriteSlugsAllowed,
  favoriteSlugsFromUser,
  resolveFavoriteTeamTitles,
  sanitizeFavoriteSlug,
  uniqueFavoriteSlugs,
} from "@/lib/favorite-teams";

function sanitizeDisplayName(raw: string) {
  return raw.replace(/\s+/g, " ").trim().slice(0, 24);
}

function sanitizeUsername(raw: string) {
  const stripped = raw.trim().replace(/^@+/, "").toLowerCase();
  return stripped.replace(/[^a-z0-9._]/g, "").slice(0, 20);
}

function isValidDisplayName(name: string) {
  return name.length >= 2 && name.length <= 24;
}

function isValidUsername(name: string) {
  return name.length === 0 || (name.length >= 3 && name.length <= 20 && /^[a-z0-9._]+$/.test(name));
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
  }

  const cfg = await getGameConfig().catch(() => null);
  const xpPerLevel = Math.max(1, cfg?.xpPerLevel ?? DEFAULT_XP_PER_LEVEL);
  const xpNext = xpToNextLevel(user.xp, xpPerLevel);

  const categoryRows = await prisma.playerCategoryStat.findMany({
    where: {
      userId: user.id,
      category: { isActive: true },
      OR: [
        { attemptCount: { gt: 0 } },
        { roundsPlayed: { gt: 0 } },
      ],
    },
    include: {
      category: { select: { id: true, slug: true, titleFa: true, sortOrder: true } },
    },
    orderBy: [{ roundsWon: "desc" }, { correctCount: "desc" }, { updatedAt: "desc" }],
    take: 12,
  });

  const categoryStats = categoryRows.map((row) => {
    const accuracyPct =
      row.attemptCount > 0
        ? Math.round((row.correctCount / row.attemptCount) * 100)
        : 0;
    return {
      categoryId: row.category.id,
      slug: row.category.slug,
      titleFa: row.category.titleFa,
      correctCount: row.correctCount,
      attemptCount: row.attemptCount,
      roundsPlayed: row.roundsPlayed,
      roundsWon: row.roundsWon,
      accuracyPct,
    };
  });

  const clubBadges = await listPlayerClubBadges(user.id);
  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { favoriteClubSlug: true, favoriteClubSlugs: true },
  });
  const favoriteClubSlugs = favoriteSlugsFromUser(profile ?? {});
  const favoriteTeams = await resolveFavoriteTeamTitles(favoriteClubSlugs);

  return NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      phoneMasked: maskPhone(user.phone),
      displayName: user.displayName,
      username: user.username,
      avatarKey: user.avatarKey,
      level: user.level,
      xp: user.xp,
      xpNext,
      coin: user.coin,
      fan: user.fan,
      money: user.money,
      vaultStored: user.vaultStored,
      vaultLevel: user.vaultLevel,
      ratingClassic: user.ratingClassic,
      soloBestScore: user.soloBestScore,
      league: leagueFromRating(user.ratingClassic),
      needsOnboarding: isPlaceholderDisplayName(user.displayName),
      favoriteClubSlug: favoriteClubSlugs[0] ?? profile?.favoriteClubSlug ?? null,
      favoriteClubSlugs,
      favoriteTeams,
    },
    categoryStats,
    clubBadges,
  });
}

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
  }

  let body: {
    displayName?: unknown;
    username?: unknown;
    avatarKey?: unknown;
    favoriteClubSlug?: unknown;
    favoriteClubSlugs?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "بدنه نامعتبر" }, { status: 400 });
  }

  const data: {
    displayName?: string;
    username?: string | null;
    avatarKey?: string | null;
    favoriteClubSlug?: string | null;
    favoriteClubSlugs?: string[];
  } = {};

  if (typeof body.displayName === "string") {
    const displayName = sanitizeDisplayName(body.displayName);
    if (!isValidDisplayName(displayName)) {
      return NextResponse.json(
        { ok: false, error: "نام باید بین ۲ تا ۲۴ کاراکتر باشد" },
        { status: 400 },
      );
    }
    data.displayName = displayName;
  }

  if (typeof body.username === "string") {
    const rawHandle = body.username.trim().replace(/^@+/, "");
    // Non-empty input that strips to nothing (e.g. «تست!!») must error — never clear silently.
    if (rawHandle.length > 0 && !/^[a-zA-Z0-9._]+$/.test(rawHandle)) {
      return NextResponse.json(
        { ok: false, error: "نام کاربری فقط حرف انگلیسی، عدد، . و _" },
        { status: 400 },
      );
    }
    const username = sanitizeUsername(body.username);
    if (!isValidUsername(username)) {
      return NextResponse.json(
        { ok: false, error: "نام کاربری ۳–۲۰ حرف انگلیسی، عدد، . یا _" },
        { status: 400 },
      );
    }
    data.username = username.length ? username : null;
  }

  if (body.avatarKey === null) {
    data.avatarKey = null;
  } else if (typeof body.avatarKey === "string") {
    if (!isValidAvatarKey(body.avatarKey)) {
      return NextResponse.json({ ok: false, error: "آواتار نامعتبر" }, { status: 400 });
    }
    data.avatarKey = body.avatarKey;
  }

  if (body.favoriteClubSlugs !== undefined) {
    const slugs = uniqueFavoriteSlugs(body.favoriteClubSlugs);
    const allowed = await assertFavoriteSlugsAllowed(slugs);
    if (!allowed.ok) {
      return NextResponse.json({ ok: false, error: allowed.error }, { status: 400 });
    }
    data.favoriteClubSlugs = slugs;
    data.favoriteClubSlug = slugs[0] ?? null;
  } else if (body.favoriteClubSlug === null || body.favoriteClubSlug === "") {
    data.favoriteClubSlug = null;
    data.favoriteClubSlugs = [];
  } else if (typeof body.favoriteClubSlug === "string") {
    const slug = sanitizeFavoriteSlug(body.favoriteClubSlug);
    if (!slug) {
      data.favoriteClubSlug = null;
      data.favoriteClubSlugs = [];
    } else {
      const allowed = await assertFavoriteSlugsAllowed([slug]);
      if (!allowed.ok) {
        return NextResponse.json({ ok: false, error: allowed.error }, { status: 400 });
      }
      data.favoriteClubSlug = slug;
      data.favoriteClubSlugs = [slug];
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ ok: false, error: "چیزی برای ذخیره نیست" }, { status: 400 });
  }

  try {
    const nextName = data.displayName ?? user.displayName;
    const identityDone = !isPlaceholderDisplayName(nextName);
    const prior = identityDone
      ? await prisma.user.findUnique({
          where: { id: user.id },
          select: { onboardingCompletedAt: true },
        })
      : null;
    const markComplete = identityDone && !prior?.onboardingCompletedAt;

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...data,
        ...(markComplete ? { onboardingCompletedAt: new Date() } : {}),
      },
      select: {
        id: true,
        displayName: true,
        username: true,
        avatarKey: true,
        level: true,
        xp: true,
        coin: true,
        fan: true,
        money: true,
        ratingClassic: true,
        soloBestScore: true,
        favoriteClubSlug: true,
        favoriteClubSlugs: true,
      },
    });
    const savedSlugs = favoriteSlugsFromUser(updated);
    const favoriteTeams = await resolveFavoriteTeamTitles(savedSlugs);

    if (markComplete) {
      const { recordProductEvent } = await import("@/lib/product-events");
      await recordProductEvent({
        name: "identity_complete",
        userId: user.id,
        props: { source: "onboarding" },
      });
    }

    if (data.favoriteClubSlugs && data.favoriteClubSlugs.length > 0) {
      const { bumpMissions, invalidateMissionsListCache } = await import("@/lib/missions");
      invalidateMissionsListCache(user.id);
      await bumpMissions(user.id, { favoriteClub: 1 });
    }

    return NextResponse.json({
      ok: true,
      user: {
        ...updated,
        favoriteClubSlug: savedSlugs[0] ?? null,
        favoriteClubSlugs: savedSlugs,
        favoriteTeams,
        league: leagueFromRating(updated.ratingClassic),
        needsOnboarding: isPlaceholderDisplayName(updated.displayName),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        { ok: false, error: "این نام کاربری قبلاً گرفته شده" },
        { status: 409 },
      );
    }
    return NextResponse.json({ ok: false, error: "ذخیره ناموفق" }, { status: 500 });
  }
}
