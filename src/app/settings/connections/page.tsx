"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Cable } from "lucide-react";
import { SectionShell } from "@/components/settings/section-shell";
import { ConnectionsHub } from "@/components/settings/connections-hub";

function ConnectionsPage() {
  const t = useTranslations("settings.connections");
  const params = useSearchParams();
  const requested = params.get("tab");
  const initialTab =
    requested === "add" || requested === "import" || requested === "connected"
      ? requested
      : "connected";
  return (
    <SectionShell title={t("title")} description={t("description")} icon={<Cable aria-hidden />}>
      <ConnectionsHub initialTab={initialTab} />
    </SectionShell>
  );
}

function ConnectionsLoading() {
  const t = useTranslations("settings.connections");
  return <p role="status">{t("loading")}</p>;
}

export default function ConnectionsSettingsPage() {
  return (
    <Suspense fallback={<ConnectionsLoading />}>
      <ConnectionsPage />
    </Suspense>
  );
}
