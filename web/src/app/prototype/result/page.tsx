import { Suspense } from "react";
import { ResultClient } from "./ResultClient";

export default function ResultPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border/60 bg-bg/50 px-4 py-6 text-center text-sm font-bold text-secondary">
          در حال آماده‌سازی نتیجه…
        </div>
      }
    >
      <ResultClient />
    </Suspense>
  );
}
