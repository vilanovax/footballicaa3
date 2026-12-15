import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  ANON_PRODUCT_EVENTS,
  CLIENT_PRODUCT_EVENTS,
  recordProductEvent,
  sanitizeEventProps,
  type ClientProductEvent,
} from "@/lib/product-events";
import { assertSameOrigin, rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();

    const body = (await req.json()) as { name?: string; props?: unknown };
    const name = body.name ?? "";
    if (!CLIENT_PRODUCT_EVENTS.includes(name as ClientProductEvent)) {
      return NextResponse.json({ ok: false, error: "رویداد نامعتبر" }, { status: 400 });
    }

    if (!user && !ANON_PRODUCT_EVENTS.has(name)) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }

    rateLimitOrThrow(userOrIpKey("product-event", req, user?.id), 40, 60_000);

    await recordProductEvent({
      name,
      userId: user?.id ?? null,
      props: sanitizeEventProps(body.props),
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
