import { redirect } from "next/navigation";

/** Aggregators are part of the one Connections hub now. */
export default function AggregatorsSettingsRedirect() {
  redirect("/settings/connections?tab=add");
}
