import { Suspense } from "react";
import { loadHomeBootstrap } from "@/lib/player-bootstrap";
import Home2Client from "./Home2Client";

function Home2Fallback() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="h-44 animate-pulse rounded-[24px] border border-border/40 bg-elevated/40" />
      <div className="h-24 animate-pulse rounded-2xl border border-border/40 bg-elevated/30" />
    </div>
  );
}

async function Home2Loader() {
  const initial = await loadHomeBootstrap();
  return <Home2Client initial={initial} />;
}

export default function Home2Page() {
  return (
    <Suspense fallback={<Home2Fallback />}>
      <Home2Loader />
    </Suspense>
  );
}
