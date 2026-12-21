import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { listWorkspaceDevices } from "@penny/db";
import { PairTokenForm } from "@/components/v3/pair-token-form";
import { SyncDevices } from "@/components/v3/sync-devices";
import { pageAccess } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3PairPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const t = await getTranslations("v3Pair");
  const tSync = await getTranslations("v3Sync");
  const params = await searchParams;
  const db = v3Database();
  const access = await pageAccess();
  let devices: Awaited<ReturnType<typeof listWorkspaceDevices>> | null = null;
  if (db && access.role === "admin") {
    devices = await listWorkspaceDevices(db, access.workspaceId).catch(() => null);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {params.token ? <PairTokenForm initialToken={params.token} /> : null}

      {access.role === "admin" && db ? (
        <>
          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="text-lg font-semibold">{t("adminTitle")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("adminHint")}</p>
          </section>
          <SyncDevices initial={devices ?? []} workspaceId={access.workspaceId} />
        </>
      ) : (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {tSync("setup")}
        </p>
      )}

      <p className="text-sm text-muted-foreground">
        {t("privacyNote")}{" "}
        <Link href="/v3/sync" className="font-medium text-primary hover:underline">
          {t("goSync")}
        </Link>
      </p>
    </div>
  );
}
