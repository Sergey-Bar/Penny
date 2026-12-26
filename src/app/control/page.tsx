import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Legacy Money Center URL: it is the control tab of Today now. */
export default function ControlPage() {
  redirect("/?view=today&tab=control");
}
