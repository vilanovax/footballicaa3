import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  ENTRY_AB_COOKIE,
  ENTRY_AB_MAX_AGE_SEC,
  entryPathForVariant,
  isEntryAbVariant,
  pickEntryAbVariant,
  type EntryAbVariant,
} from "@/lib/entry-ab";

/**
 * Sticky entry A/B on `/` only.
 * Override: `/?ab=play_first` or `/?ab=otp_first`
 */
export function middleware(req: NextRequest) {
  if (req.nextUrl.pathname !== "/") {
    return NextResponse.next();
  }

  const forced = req.nextUrl.searchParams.get("ab");
  let variant: EntryAbVariant | null = isEntryAbVariant(forced)
    ? forced
    : null;

  const existing = req.cookies.get(ENTRY_AB_COOKIE)?.value;
  if (!variant && isEntryAbVariant(existing)) {
    variant = existing;
  }

  let assignNew = false;
  if (!variant) {
    variant = pickEntryAbVariant();
    assignNew = true;
  }

  const dest = new URL(entryPathForVariant(variant), req.url);
  // Preserve non-ab query (e.g. next) except we only care about entry.
  const res = NextResponse.redirect(dest);

  if (assignNew || (forced && forced !== existing)) {
    res.cookies.set(ENTRY_AB_COOKIE, variant, {
      path: "/",
      maxAge: ENTRY_AB_MAX_AGE_SEC,
      sameSite: "lax",
      httpOnly: false,
    });
  }

  return res;
}

export const config = {
  matcher: ["/"],
};
