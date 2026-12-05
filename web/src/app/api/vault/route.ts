import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  depositToVault,
  getVaultSnapshot,
  upgradeVault,
  withdrawFromVault,
} from "@/lib/vault-ops";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

function clientSnap(snap: Awaited<ReturnType<typeof getVaultSnapshot>>) {
  return {
    money: snap.money,
    vaultStored: snap.vaultStored,
    vaultLevel: snap.vaultLevel,
    capacity: snap.capacity,
    freeSpace: snap.freeSpace,
    tier: snap.tier,
    nextTier: snap.nextTier,
    tiers: snap.tiers,
  };
}

/** GET — current vault + wallet for the logged-in user. */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    const snap = await getVaultSnapshot(user.id);
    return NextResponse.json({ ok: true, ...clientSnap(snap) });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}

/**
 * POST body: { action: "deposit" | "withdraw" | "upgrade", amount?: number | "all" }
 * deposit/withdraw default amount = "all"
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("vault", req, user.id), 40, 60_000);

    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      amount?: number | "all";
    };
    const action = body.action;
    const amount = body.amount === undefined ? "all" : body.amount;

    if (action === "deposit") {
      const result = await depositToVault(user.id, amount);
      return NextResponse.json({
        ok: true,
        kind: "deposit",
        moved: result.moved,
        ...clientSnap(result),
      });
    }

    if (action === "withdraw") {
      const result = await withdrawFromVault(user.id, amount);
      return NextResponse.json({
        ok: true,
        kind: "withdraw",
        moved: result.moved,
        ...clientSnap(result),
      });
    }

    if (action === "upgrade") {
      const result = await upgradeVault(user.id);
      return NextResponse.json({
        ok: true,
        kind: "upgrade",
        paid: result.paid,
        ...clientSnap(result),
      });
    }

    return NextResponse.json({ ok: false, error: "اکشن نامعتبر" }, { status: 400 });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) < 500
    ) {
      return securityErrorResponse(error);
    }
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}
