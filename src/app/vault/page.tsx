import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { VaultView } from "@/components/vault/vault-view";
import { requireOnboardingComplete } from "@/server/lib/active-workspace";
import { getTranslations } from "next-intl/server";

export const dynamic = "force-dynamic";

export default async function VaultPage() {
  await requireOnboardingComplete();
  const t = await getTranslations("vault");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("subtitle")} />
      <div className="mx-auto w-full max-w-[1200px] px-4 pb-10 md:px-6 lg:px-8">
        <VaultView />
      </div>
    </AppShell>
  );
}
