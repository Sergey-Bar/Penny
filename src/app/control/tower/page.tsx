import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { ControlTower } from "@/components/control/control-tower";

export default async function ControlTowerPage() {
  const t = await getTranslations("controlTower");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("subtitle")} />
      <div className="mx-auto w-full max-w-[1920px] px-4 py-6 md:px-8">
        <ControlTower />
      </div>
    </AppShell>
  );
}
