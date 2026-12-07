import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, user: null }, { status: 401 });
  }
  return NextResponse.json(
    {
      ok: true,
      user: {
        id: user.id,
        phone: user.phone,
        displayName: user.displayName,
        username: user.username,
        avatarKey: user.avatarKey,
        level: user.level,
        xp: user.xp,
        coin: user.coin,
        fan: user.fan,
        money: user.money,
        vaultStored: user.vaultStored,
        vaultLevel: user.vaultLevel,
        ratingClassic: user.ratingClassic,
        soloBestScore: user.soloBestScore,
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
