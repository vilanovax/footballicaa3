import { redirect } from "next/navigation";

/**
 * Fallback if middleware is skipped — play-first is the default product path.
 * A/B sticky routing for `/` lives in `src/middleware.ts`.
 */
export default function RootPage() {
  redirect("/prototype/welcome");
}
