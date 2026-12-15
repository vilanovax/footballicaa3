import type { ClientProductEvent } from "@/lib/product-events";

/** Fire-and-forget home funnel event. Survives the navigation that follows the click. */
export function trackProductEvent(
  name: ClientProductEvent,
  props: Record<string, string | number | boolean>,
) {
  if (typeof window === "undefined") return;
  const body = JSON.stringify({ name, props });
  void fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
    credentials: "same-origin",
  }).catch(() => {
    /* analytics must not surface in the game */
  });
}
