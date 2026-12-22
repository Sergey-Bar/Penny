import { redirect } from "next/navigation";

/** The family document now lives under the v3 household hub. */
export default function LegacySettingsRedirect() {
  redirect("/v3/household/legacy");
}
