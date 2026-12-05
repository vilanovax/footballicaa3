import { redirect } from "next/navigation";

/** Legacy archive → canonical Ship rankings. */
export default function RankingsArchiveRedirect() {
  redirect("/prototype/rankings2");
}
