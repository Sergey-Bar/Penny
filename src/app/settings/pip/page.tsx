import { redirect } from "next/navigation";

/** Pip memory and consent now live under AI. */
export default function PipSettingsRedirect() {
  redirect("/settings/ai#pip");
}
