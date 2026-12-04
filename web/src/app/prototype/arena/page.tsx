import { Suspense } from "react";
import { ArenaClient } from "./ArenaClient";

export default function ArenaPage() {
  return (
    <Suspense fallback={<div className="text-sm text-secondary">در حال بارگذاری آرنا…</div>}>
      <ArenaClient />
    </Suspense>
  );
}
