import { redirect } from "next/navigation";

/** The old bank settings page is now the Connections hub. */
export default function BankSettingsRedirect() {
  redirect("/settings/connections");
}
