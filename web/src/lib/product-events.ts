import { prisma } from "@/lib/db";

export const CLIENT_PRODUCT_EVENTS = ["home_primary_click", "home_play_start"] as const;

export type ClientProductEvent = (typeof CLIENT_PRODUCT_EVENTS)[number];

const PROP_KEYS = new Set(["cta", "hadYourTurn", "mode", "source", "kind", "ruleVersion"]);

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
