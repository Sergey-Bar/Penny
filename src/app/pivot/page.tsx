import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Legacy pivot URL: it is the pivot tab of Reports now. */
export default function PivotPage() {
  redirect("/reports?tab=pivot");
}
