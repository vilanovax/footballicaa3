import { redirect } from "next/navigation";

/** Profile 2 design shipped — canonical route is `/prototype/profile`. */
export default function Profile2Redirect() {
  redirect("/prototype/profile");
}
