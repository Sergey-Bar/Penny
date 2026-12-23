import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Legacy calendar URL: it is the calendar tab of Planned now. */
export default function CalendarPage() {
  redirect("/planned?tab=calendar");
}
