import { loadHomeBootstrap } from "@/lib/player-bootstrap";
import Home2Client from "./Home2Client";

export default async function Home2Page() {
  const initial = await loadHomeBootstrap();
  return <Home2Client initial={initial} />;
}
