import { prisma } from "@/lib/db";
import {
  ONBOARDING_FUNNEL_EVENTS,
  ONBOARDING_PROP_KEYS,
} from "@/lib/onboarding-constants";

export const CLIENT_PRODUCT_EVENTS = [
  "home_primary_click",
  "home_play_start",
  ...ONBOARDING_FUNNEL_EVENTS,
] as const;

export type ClientProductEvent = (typeof CLIENT_PRODUCT_EVENTS)[number];

/** Events allowed before login (play-first funnel). */
export const ANON_PRODUCT_EVENTS = new Set<string>([
  "welcome_view",
  "demo_start",
  "demo_complete",
  "otp_request",
  "entry_ab_assign",
]);

const PROP_KEYS = new Set([
  "cta",
  "hadYourTurn",
  "mode",
  "source",
  "kind",
  "ruleVersion",
  ...ONBOARDING_PROP_KEYS,
]);

export function sanitizeEventProps(input: unknown): Record<string, string | number | boolean> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!PROP_KEYS.has(key)) continue;
    if (typeof value === "string") out[key] = value.slice(0, 80);
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "boolean") out[key] = value;
  }
  return out;
}

/** Never throws — a missed analytics row must not fail the match. */
export async function recordProductEvent(input: {
  name: string;
  userId?: string | null;
  matchId?: string | null;
  props?: Record<string, string | number | boolean | null>;
}) {
  try {
    await prisma.productEvent.create({
      data: {
        name: input.name,
        userId: input.userId ?? null,
        matchId: input.matchId ?? null,
        props: input.props ?? undefined,
      },
    });
  } catch (err) {
    console.error("product-event", input.name, err);
  }
}
