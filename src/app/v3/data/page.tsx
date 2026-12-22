import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { previewExitBundle, previewWorkspaceWipe, wipeWorkspaceData } from "@penny/db";
import { Button } from "@/components/ui/button";
import { V3DataBackupCard } from "@/components/v3/data-backup-card";
import { V3ExitBundleCard } from "@/components/v3/exit-bundle-card";
import { pageAccess } from "@/server/v3/page-workspace";
import { requireV3Database, v3Database } from "@/server/v3/db";
import { dumpPostgres } from "@/server/v3/pg-dump";
import { isLockEnabled } from "@/server/lib/app-lock";
import { lockReauth } from "@/server/lib/lock-reauth";

async function wipeAction(formData: FormData) {
  "use server";
  // Server actions post to this page outside the proxy's /api member rules: check the role here.
  const access = await pageAccess();
  if (access.role !== "admin") redirect("/v3/data");
  const refused = await lockReauth(formData.get("secret"));
  if (refused) {
    const body = (await refused.json().catch(() => ({}))) as { error?: string };
    redirect(
      `/v3/data?error=lock_${body.error === "wait" ? "wait" : body.error === "wrong" ? "wrong" : "failed"}`,
    );
  }
  const outcome = await wipeWorkspaceData(
    requireV3Database(),
    access.workspaceId,
    { confirm: formData.get("confirm") },
    { beforeDelete: () => dumpPostgres("before-wipe") },
  );
  if (outcome.kind === "blocked") redirect("/v3/data?error=confirm");
  redirect("/v3/data?done=wipe");
}

function errorKey(error: string): string {
  if (error === "confirm") return "confirmError";
  if (error === "lock_wrong") return "lockErrorWrong";
  if (error === "lock_wait") return "lockErrorWait";
  if (error.startsWith("lock_")) return "lockErrorFailed";
  if (error === "forbidden") return "forbiddenError";
  return "confirmError";
}

export default async function V3DataPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; done?: string }>;
}) {
  const t = await getTranslations("v3Data");
  const db = v3Database();
  const params = await searchParams;
  if (!db) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {t("setup")}
        </p>
      </div>
    );
  }
  const access = await pageAccess();
  if (access.role !== "admin") {
    return (
      <div
        className="mx-auto max-w-2xl space-y-3 rounded-2xl border border-border bg-card p-6"
        role="alert"
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">{t("title")}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{t("forbiddenTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("forbiddenHint")}</p>
      </div>
    );
  }
  const workspaceId = access.workspaceId;
  const preview = await previewWorkspaceWipe(db, workspaceId);
  const exitPreview = await previewExitBundle(db, workspaceId);
  const lockEnabled = isLockEnabled();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {params.error ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {t(errorKey(params.error))}
        </p>
      ) : null}
      {params.done === "wipe" ? (
        <p
          role="status"
          className="rounded-xl border border-status-on-track/40 bg-status-on-track/10 px-3 py-2 text-sm"
        >
          {t("wipeSuccess")}
        </p>
      ) : null}

      <V3DataBackupCard workspaceId={workspaceId} lockEnabled={lockEnabled} />

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-semibold">{t("exportTitle")}</h2>
        <p className="mb-3 max-w-3xl text-sm text-muted-foreground">{t("exportHint")}</p>
        <a
          href="/api/v3/data/export"
          download
          className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-hover"
        >
          {t("export")}
        </a>
      </section>

      <V3ExitBundleCard workspaceId={workspaceId} preview={exitPreview} />

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-semibold">{t("diagnosticsTitle")}</h2>
        <p className="mb-3 max-w-3xl text-sm text-muted-foreground">{t("diagnosticsHint")}</p>
        <a
          href="/api/v3/diagnostics"
          download
          className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-hover"
        >
          {t("diagnosticsDownload")}
        </a>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-semibold">{t("wipeTitle")}</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("wipeHint")}</p>
        <p className="mt-2 text-sm font-medium">{t("preview", { count: preview.totalRows })}</p>
        <ul className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
          {preview.tables.slice(0, 8).map((row) => (
            <li key={row.table}>
              {row.table}: {row.rows}
            </li>
          ))}
        </ul>
        <form action={wipeAction} className="mt-4 space-y-3">
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("confirmLabel")}</span>
            <input
              name="confirm"
              required
              autoComplete="off"
              className="h-11 w-48 rounded-xl border border-input bg-background px-3 py-2"
            />
          </label>
          {lockEnabled ? (
            <label className="grid gap-1 text-sm">
              <span className="text-muted-foreground">{t("lockPassphrase")}</span>
              <input
                name="secret"
                type="password"
                autoComplete="current-password"
                className="h-11 w-56 rounded-xl border border-input bg-background px-3 py-2"
              />
            </label>
          ) : null}
          <p className="max-w-3xl text-xs text-muted-foreground">{t("confirmHint")}</p>
          <Button type="submit" variant="destructive">
            {t("wipeButton")}
          </Button>
        </form>
      </section>
    </div>
  );
}
