import { redirect } from "next/navigation";

/** Legacy archive → canonical Ship home. */
export default function HomeArchiveRedirect() {
  redirect("/prototype/home2");
}
