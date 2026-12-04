import { Suspense } from "react";
import { ResultClient } from "./ResultClient";

export default function ResultPage() {
  return (
    <Suspense fallback={<div className="text-sm text-secondary">در حال آماده‌سازی نتیجه…</div>}>
      <ResultClient />
    </Suspense>
  );
}
