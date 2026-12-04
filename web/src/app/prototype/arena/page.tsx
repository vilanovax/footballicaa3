import { Suspense } from "react";
import { ArenaClient } from "./ArenaClient";

export default function ArenaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60dvh] items-center justify-center px-4">
          <div className="rounded-2xl border border-border/60 bg-bg/50 px-5 py-6 text-center text-sm font-bold text-secondary">
            در حال آماده‌سازی آرنا…
          </div>
        </div>
      }
    >
      <ArenaClient />
    </Suspense>
  );
}
