import { prisma } from "@/lib/db";

/** Guard against stale HMR PrismaClient missing Mystery models. */
export function mysteryTables() {
  const footballer = prisma.footballer;
  const mysteryPuzzle = prisma.mysteryPuzzle;
  const mysteryHand = prisma.mysteryHand;
  if (
    !footballer ||
    typeof footballer.findMany !== "function" ||
    !mysteryPuzzle ||
    typeof mysteryPuzzle.findMany !== "function"
  ) {
    throw Object.assign(
      new Error(
        "کلاینت دیتابیس قدیمی است. یک‌بار dev server را ری‌استارت کن (یا prisma generate).",
      ),
      { status: 503 },
    );
  }
  return { footballer, mysteryPuzzle, mysteryHand };
}
