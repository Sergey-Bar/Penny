import { redirect } from "next/navigation";

/** Language now lives in Appearance; old links keep working through the #language anchor. */
export default function LanguageSettingsRedirect() {
  redirect("/settings/appearance#language");
}
