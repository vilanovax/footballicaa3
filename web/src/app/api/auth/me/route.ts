import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isValidAvatarKey, pickSampleAvatarKey } from "@/lib/avatars";
import { prisma } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, user: null }, { status: 401 });
  }

  let avatarKey = user.avatarKey;
  if (!isValidAvatarKey(avatarKey)) {
    const nextKey = pickSampleAvatarKey(user.id || user.phone || user.displayName);
    await prisma.user.update({
      where: { id: user.id },
      data: { avatarKey: nextKey },
    });
    avatarKey = nextKey;
  }

  return NextResponse.json(
    {
      ok: true,
      user: {
        id: user.id,
        phone: user.phone,
        displayName: user.displayName,
        username: user.username,
        avatarKey,
        level: user.level,
        xp: user.xp,
        coin: user.coin,
        fan: user.fan,
        money: user.money,
        vaultStored: user.vaultStored,
        vaultLevel: user.vaultLevel,
        ratingClassic: user.ratingClassic,
        soloBestScore: user.soloBestScore,
        higherBestStreak: user.higherBestStreak,
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
