import { redirect } from "next/navigation";

/** Legacy archive → canonical Ship missions. */
export default function MissionsArchiveRedirect() {
  redirect("/prototype/missions2");
}
