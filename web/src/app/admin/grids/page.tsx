import { redirect } from "next/navigation";

export default function LegacyGridsRedirect() {
  redirect("/admin/tic-tac-toe");
}
