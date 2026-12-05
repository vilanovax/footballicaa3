import { redirect } from "next/navigation";

/** A/B closed — profile2 won; canonical Ship route is `/prototype/profile`. */
export default function Profile2Redirect() {
  redirect("/prototype/profile");
}
