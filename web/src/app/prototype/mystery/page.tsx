import { Suspense } from "react";
import MysteryClient from "./MysteryClient";

export default function MysteryPage() {
  return (
    <Suspense
      fallback={
        <div className="py-10 text-center text-sm font-bold text-secondary">بارگذاری…</div>
      }
    >
      <MysteryClient />
    </Suspense>
  );
}
