import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { previewWorkspaceWipe, wipeWorkspaceData } from "@penny/db";
import { Button } from "@/components/ui/button";
import { headers } from "next/headers";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { requireV3Database, v3Database } from "@/server/v3/db";
import { dumpPostgres } from "@/server/v3/pg-dump";
import { accessEnabled, currentUser } from "@/server/lib/user-access";

async function wipeAction(formData: FormData) {
  "use server";
  // Server actions post to this page, outside the proxy's /api member rules: check here.
  const user = currentUser(
    new Request("http://localhost", { headers: new Headers(await headers()) }),
  );
  if (accessEnabled() && !user?.isAdmin) redirect("/v3/data?error=forbidden");
  const outcome = await wipeWorkspaceData(
    requireV3Database(),
    await pageWorkspaceId(),
    { confirm: formData.get("confirm") },
    { beforeDelete: () => dumpPostgres("before-wipe") },
  );
  if (outcome.kind === "blocked") redirect("/v3/data?error=confirm");
  redirect("/v3/data");
}

export default async function V3DataPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const t = await getTranslations("v3Data");
  const db = v3Database();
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
  const workspaceId = await pageWorkspaceId();
  const preview = await previewWorkspaceWipe(db, workspaceId);
  const params = await searchParams;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {params.error ? (
        <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t(params.error === "forbidden" ? "forbiddenError" : "confirmError")}
        </p>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-semibold">{t("exportTitle")}</h2>
        <p className="mb-3 max-w-3xl text-sm text-muted-foreground">{t("exportHint")}</p>
        <a
          href="/api/v3/data/export"
          download
          className="inline-flex items-center rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-hover"
        >
          {t("export")}
        </a>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-semibold">{t("diagnosticsTitle")}</h2>
        <p className="mb-3 max-w-3xl text-sm text-muted-foreground">{t("diagnosticsHint")}</p>
        <a
          href="/api/v3/diagnostics"
          download
          className="inline-flex items-center rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-hover"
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
              className="w-48 rounded-xl border border-input bg-background px-3 py-2"
            />
          </label>
          <p className="max-w-3xl text-xs text-muted-foreground">{t("confirmHint")}</p>
          <Button type="submit" variant="destructive">
            {t("wipeButton")}
          </Button>
        </form>
      </section>
    </div>
  );
}
