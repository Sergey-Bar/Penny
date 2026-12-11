"use client";

import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { Database } from "lucide-react";
import { SectionShell } from "@/components/settings/section-shell";
import {
  DangerZone,
  ExcludedMerchantsCard,
  ShowBrowserCard,
} from "@/components/settings/data-cards";
import { ExportCard } from "@/components/settings/export-card";
import { NotificationQuietCard } from "@/components/settings/notification-quiet-card";
import { DiagnosticsCard } from "@/components/settings/diagnostics-card";
import { AutoBackupCard } from "@/components/settings/auto-backup-card";
import { BackupCard } from "@/components/settings/backup-card";
import { WipeCard } from "@/components/settings/wipe-card";
import { EmailIngestCard } from "@/components/settings/email-ingest-card";

export default function DataSettingsPage() {
  const t = useTranslations("settings.data");
  return (
    <SectionShell title={t("title")} description={t("description")} icon={<Database aria-hidden />}>
      <Suspense fallback={<p role="status">{t("loading")}</p>}>
        <div className="space-y-7">
          <ExportCard />
          <NotificationQuietCard />
          <DiagnosticsCard />
          <EmailIngestCard />
          <div id="backup" className="scroll-mt-20">
            <BackupCard />
          </div>
          <AutoBackupCard />
          <ExcludedMerchantsCard />
          <ShowBrowserCard />
          <div id="danger" className="scroll-mt-20 space-y-7">
            <DangerZone />
            <WipeCard />
          </div>
        </div>
      </Suspense>
    </SectionShell>
  );
}
