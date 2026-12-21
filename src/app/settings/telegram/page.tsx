import { redirect } from "next/navigation";

/** Telegram now lives under Remote access. */
export default function TelegramSettingsRedirect() {
  redirect("/settings/remote#telegram");
}
