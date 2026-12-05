import { Suspense } from "react";
import { loadRankingsBootstrap } from "@/lib/player-bootstrap";
import Rankings2Client from "./Rankings2Client";

function RankingsFallback() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="h-36 animate-pulse rounded-2xl border border-border/40 bg-elevated/40" />
      <div className="h-12 animate-pulse rounded-xl border border-border/40 bg-elevated/30" />
      <div className="h-12 animate-pulse rounded-xl border border-border/40 bg-elevated/30" />
    </div>
  );
}

async function RankingsLoader() {
  const initial = await loadRankingsBootstrap("rating");
  return <Rankings2Client initial={initial} />;
}

export default function Rankings2Page() {
  return (
    <Suspense fallback={<RankingsFallback />}>
      <RankingsLoader />
    </Suspense>
  );
}
