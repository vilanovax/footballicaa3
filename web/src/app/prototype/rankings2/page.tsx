import { loadRankingsBootstrap } from "@/lib/player-bootstrap";
import Rankings2Client from "./Rankings2Client";

export default async function Rankings2Page() {
  const initial = await loadRankingsBootstrap("rating");
  return <Rankings2Client initial={initial} />;
}
