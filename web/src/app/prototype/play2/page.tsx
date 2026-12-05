import { redirect } from "next/navigation";

/** A/B closed — play2 won; canonical Ship route is `/prototype/play`. */
export default function Play2Redirect() {
  redirect("/prototype/play");
}
