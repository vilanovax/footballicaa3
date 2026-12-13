import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isValidAvatarKey, pickSampleAvatarKey } from "@/lib/avatars";
import { prisma } from "@/lib/db";
import { isPlaceholderDisplayName, maskPhone } from "@/lib/phone-mask";

export async function GET() {
  const user = await getSessionUser();
  // 200 + ok:false avoids noisy 401s in the browser console before login.
  if (!user) {
    return NextResponse.json(
      { ok: false, user: null },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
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
        phoneMasked: maskPhone(user.phone),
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
        needsOnboarding: isPlaceholderDisplayName(user.displayName),
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
