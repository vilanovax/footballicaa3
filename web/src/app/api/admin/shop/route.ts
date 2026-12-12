import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { invalidateGameConfigCache } from "@/lib/game-config";
import {
  getShopAdminReport,
  updateShopAdminSettings,
  type ShopAdminSettings,
} from "@/lib/shop-lifelines";
import { assertSameOrigin, securityErrorResponse } from "@/lib/security";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const daysRaw = Number(url.searchParams.get("days") ?? "30");
    const days = Number.isFinite(daysRaw) ? daysRaw : 30;
    const report = await getShopAdminReport(days);
    return NextResponse.json(
      { ok: true, ...report },
      { headers: { "Cache-Control": "private, max-age=5" } },
    );
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    assertSameOrigin(req);
    await requireAdmin();
    const body = (await req.json().catch(() => ({}))) as Partial<ShopAdminSettings>;
    const settings = await updateShopAdminSettings(body);
    invalidateGameConfigCache();
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) < 500
    ) {
      return securityErrorResponse(error);
    }
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
