import { loadMissionsBootstrap } from "@/lib/player-bootstrap";
import Missions2Client from "./Missions2Client";

export default async function Missions2Page() {
  const initial = await loadMissionsBootstrap();
  return <Missions2Client initial={initial} />;
}
