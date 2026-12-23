import { getTranslations } from "next-intl/server";
import { Globe2 } from "lucide-react";
import { SectionShell } from "@/components/settings/section-shell";
import { RemoteAccessCard } from "@/components/settings/remote-access-card";
import { TelegramSettings } from "@/components/settings/telegram-settings";

export default async function RemoteAccessPage() {
  const t = await getTranslations("remoteAccess");
  return (
    <>
      <SectionShell title={t("title")} description={t("description")} icon={<Globe2 aria-hidden />}>
        <RemoteAccessCard />
      </SectionShell>
      <div id="telegram" className="mt-6 scroll-mt-20">
        <TelegramSettings />
      </div>
    </>
  );
}
