import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  claimWeek1Summary,
  getWeek1Summary,
  markWeek1Seen,
} from "@/lib/week1-summary";
import {
  assertSameOrigin,
  rateLimitOrThrow,
  securityErrorResponse,
  userOrIpKey,
} from "@/lib/security";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    const summary = await getWeek1Summary(user.id);
    if (summary.eligible) {
      await markWeek1Seen(user.id);
    }
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    return securityErrorResponse(error);
  }
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "وارد شو" }, { status: 401 });
    }
    rateLimitOrThrow(userOrIpKey("week1-claim", req, user.id), 10, 60_000);
    const result = await claimWeek1Summary(user.id);
    return NextResponse.json(result);
  } catch (error) {
    return securityErrorResponse(error);
  }
}
