import { Suspense } from "react";
import { parseLeaderboardBoard } from "@/lib/leaderboard";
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

async function RankingsLoader({
  searchParams,
}: {
  searchParams: Promise<{ board?: string }>;
}) {
  const sp = await searchParams;
  const board = parseLeaderboardBoard(sp.board);
  const initial = await loadRankingsBootstrap(board);
  return <Rankings2Client initial={initial} />;
}

export default function Rankings2Page({
  searchParams,
}: {
  searchParams: Promise<{ board?: string }>;
}) {
  return (
    <Suspense fallback={<RankingsFallback />}>
      <RankingsLoader searchParams={searchParams} />
    </Suspense>
  );
}
