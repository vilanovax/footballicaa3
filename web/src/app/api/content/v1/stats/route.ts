import { NextResponse } from "next/server";
import {
  contentApiErrorResponse,
  requireContentApiAuth,
} from "@/lib/content-api-auth";
import { getContentBankStats } from "@/lib/content-bank-stats";
import { rateLimitOrThrow, securityErrorResponse, userOrIpKey } from "@/lib/security";

/**
 * GET — bank and category inventory for the content team.
 * Query: category=slug , active=1
 */
export async function GET(req: Request) {
  try {
    const actor = requireContentApiAuth(req);
    rateLimitOrThrow(userOrIpKey("content-v1-stats", req, actor.id), 30, 60_000);

    const url = new URL(req.url);
    const data = await getContentBankStats({
      category: url.searchParams.get("category") ?? "",
      activeOnly: url.searchParams.get("active") === "1",
    });

    return NextResponse.json(
      {
        ok: true,
        actor: { id: actor.id, kind: actor.kind },
        ...data,
      },
      { headers: { "Cache-Control": "private, max-age=15" } },
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "status" in error &&
      Number((error as { status: number }).status) < 500
    ) {
      return securityErrorResponse(error);
    }
    const { body, status } = contentApiErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
