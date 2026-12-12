import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";
import {
  buyLifeline,
  buyShopPack,
  getShopCatalog,
  parseLifelineKind,
} from "@/lib/shop-lifelines";

/** Public shop catalog + wallet + packs when signed in. */
export async function GET() {
  const user = await getSessionUser();
  const catalog = await getShopCatalog(user?.id ?? null);
  return NextResponse.json({ ok: true, ...catalog });
}

/** Buy lifeline cards or a pack with coin. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("shop-buy", req, user.id), 20, 60_000);

    const body = (await req.json().catch(() => ({}))) as {
      action?: unknown;
      packId?: unknown;
      kind?: unknown;
      qty?: unknown;
    };

    if (body.action === "pack" || typeof body.packId === "string") {
      const packId = typeof body.packId === "string" ? body.packId : "";
      if (!packId) {
        return NextResponse.json({ ok: false, error: "بسته نامعتبر" }, { status: 400 });
      }
      const result = await buyShopPack({ userId: user.id, packId });
      const catalog = await getShopCatalog(user.id);
      return NextResponse.json({
        ok: true,
        action: "pack",
        packId,
        ...result,
        inventory: catalog.inventory,
        items: catalog.items,
        packs: catalog.packs,
        wallet: catalog.wallet,
      });
    }

    const kind = parseLifelineKind(body.kind);
    if (!kind) {
      return NextResponse.json({ ok: false, error: "نوع کارت نامعتبر" }, { status: 400 });
    }
    const qty = typeof body.qty === "number" ? body.qty : 1;
    const result = await buyLifeline({ userId: user.id, kind, qty });
    const catalog = await getShopCatalog(user.id);
    return NextResponse.json({
      ok: true,
      kind,
      ...result,
      inventory: catalog.inventory,
      items: catalog.items,
      packs: catalog.packs,
      wallet: catalog.wallet,
    });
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
