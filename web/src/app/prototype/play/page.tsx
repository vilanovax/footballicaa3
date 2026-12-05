import { Suspense } from "react";
import { loadPlayBootstrap } from "@/lib/player-bootstrap";
import PlayClient from "./PlayClient";

function PlayFallback() {
  return (
    <div className="play-lobby space-y-4 pb-3" aria-hidden>
      <div className="play-skel h-48 rounded-[1.35rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-16 rounded-[1.15rem]" />
      <div className="play-skel h-28 rounded-[1.15rem]" />
    </div>
  );
}

async function PlayLoader() {
  const initial = await loadPlayBootstrap();
  return <PlayClient initial={initial} />;
}

export default function PlayPage() {
  return (
    <Suspense fallback={<PlayFallback />}>
      <PlayLoader />
    </Suspense>
  );
}
