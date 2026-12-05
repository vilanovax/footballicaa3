import { Suspense } from "react";
import { loadMissionsBootstrap } from "@/lib/player-bootstrap";
import Missions2Client from "./Missions2Client";

function MissionsFallback() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="h-28 animate-pulse rounded-2xl border border-border/40 bg-elevated/40" />
      <div className="h-16 animate-pulse rounded-xl border border-border/40 bg-elevated/30" />
      <div className="h-16 animate-pulse rounded-xl border border-border/40 bg-elevated/30" />
    </div>
  );
}

async function MissionsLoader() {
  const initial = await loadMissionsBootstrap();
  return <Missions2Client initial={initial} />;
}

export default function Missions2Page() {
  return (
    <Suspense fallback={<MissionsFallback />}>
      <MissionsLoader />
    </Suspense>
  );
}
