import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import { getContentHubOverview } from "@/lib/content-hub";

/** GET — unified content hub overview (categories + packs + mode flags). */
export async function GET() {
  try {
    await requireAdmin();
    const overview = await getContentHubOverview();
    return NextResponse.json({ ok: true, ...overview });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
