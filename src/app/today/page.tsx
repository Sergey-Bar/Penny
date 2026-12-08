import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Old Home URL: one Home now lives at "/", preserving the chosen view. */
export default function TodayPage() {
  redirect("/?view=today");
}
