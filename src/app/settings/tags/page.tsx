import { redirect } from "next/navigation";

/** Tags are managed under Categories, in the Tags tab. */
export default function TagsSettingsRedirect() {
  redirect("/settings/categories?tab=tags");
}
