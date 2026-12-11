import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin";
import {
  getDisabledSoloModes,
  setDisabledSoloModes,
} from "@/lib/content-hub";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

/** GET — list disabled solo modes. */
export async function GET() {
  try {
    await requireAdmin();
    const disabledSoloModes = await getDisabledSoloModes();
    return NextResponse.json({ ok: true, disabledSoloModes });
  } catch (error) {
    const { body, status } = adminErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

/**
 * PATCH { disabledSoloModes: string[] }
 * or { mode: "career", enabled: false }
 */
export async function PATCH(req: Request) {
  try {
    assertSameOrigin(req);
    const admin = await requireAdmin();
    rateLimitOrThrow(userOrIpKey("content-modes", req, admin.id), 30, 60_000);

    const body = (await req.json().catch(() => ({}))) as {
      disabledSoloModes?: string[];
      mode?: string;
      enabled?: boolean;
    };

    let next = await getDisabledSoloModes();

    if (Array.isArray(body.disabledSoloModes)) {
      next = body.disabledSoloModes;
    } else if (typeof body.mode === "string" && typeof body.enabled === "boolean") {
      const mode = body.mode.trim().toLowerCase();
      if (body.enabled) {
        next = next.filter((m) => m !== mode);
      } else if (!next.includes(mode)) {
        next = [...next, mode];
      }
    } else {
      return NextResponse.json({ ok: false, error: "ورودی نامعتبر" }, { status: 400 });
    }

    // Never allow disabling classic via hub by accident without explicit list — classic can be disabled if listed
    const disabledSoloModes = await setDisabledSoloModes(next);
    return NextResponse.json({ ok: true, disabledSoloModes });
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
