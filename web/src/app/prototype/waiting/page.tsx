import { Suspense } from "react";
import { WaitingClient } from "./WaitingClient";

export default function WaitingPage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm font-bold text-secondary">…</div>}>
      <WaitingClient />
    </Suspense>
  );
}
