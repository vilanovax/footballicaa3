import { loadPlayBootstrap } from "@/lib/player-bootstrap";
import PlayClient from "./PlayClient";

export default async function PlayPage() {
  const initial = await loadPlayBootstrap();
  return <PlayClient initial={initial} />;
}
