import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CsvImport } from "@/components/v3/csv-import";
import { v3Database } from "@/server/v3/db";
import { pageAccess } from "@/server/v3/page-workspace";

export const dynamic = "force-dynamic";

export default async function V3ImportPage() {
  const t = await getTranslations("v3Import");
  const v3 = await getTranslations("v3");
  const db = v3Database();
  const access = db ? await pageAccess() : null;
  const canWrite = access ? access.role === "admin" || access.role === "editor" : true;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {canWrite && db ? (
        <CsvImport />
      ) : (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {t("noAccount")}
        </p>
      )}

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">{t("manualTitle")}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("manualHint")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href="/v3/money"
            className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-4 text-sm font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
          >
            {t("openMoney")}
          </Link>
          <Link
            href="/v3/data"
            className="inline-flex min-h-11 items-center rounded-xl border border-border bg-background px-4 text-sm font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
          >
            {v3("data")}
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">{t("migrationTitle")}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("migrationHint")}</p>
        <p className="mt-2 max-w-3xl rounded-xl border border-status-heads-up/40 bg-status-heads-up/10 p-3 text-sm">
          {t("migrationPreflight")}
        </p>
        <pre
          dir="ltr"
          className="mt-3 overflow-x-auto rounded-xl bg-muted p-4 text-xs leading-relaxed"
        >
          {`npm run v3:db:etl -- /path/to/penny.db "$PENNY_DATABASE_URL"\nnpm run v3:db:verify -- /path/to/penny.db "$PENNY_DATABASE_URL"`}
        </pre>
        <p className="mt-2 max-w-3xl text-xs text-muted-foreground">{t("migrationRun")}</p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">{t("bankTitle")}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("bankHint")}</p>
      </section>
    </div>
  );
}
