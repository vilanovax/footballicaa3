import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";

export async function GET() {
  try {
    const user = await requireAdmin();
    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        phone: user.phone,
        displayName: user.displayName,
      },
    });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
