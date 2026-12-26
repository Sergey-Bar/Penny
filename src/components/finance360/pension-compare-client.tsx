"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { fetchJSON } from "@/lib/api";

interface Row {
  id: string;
  wrapper: string;
  track: string;
  totalFeePct: number | null;
  returns: Record<string, number | null>;
  asOf: string | null;
  linkOnly: boolean;
  manager?: string | null;
}

interface ComparePayload {
  licensed: boolean;
  linkOnly: boolean;
  mygemelUrl: string;
  rows: Row[];
  excluded: { id: string; reasonKey: string }[];
}

export function PensionCompareClient() {
  const t = useTranslations("finance360");
  const [objective, setObjective] = useState("");
  const [wrapper, setWrapper] = useState("");
  const [risk, setRisk] = useState("");
  const [kosher, setKosher] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ComparePayload | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const payload = await fetchJSON<ComparePayload>("/api/v3/finance360/pension/compare", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          objective: objective || null,
          wrapper: wrapper || null,
          riskCapacity: risk || null,
          kosher: kosher ? true : null,
        }),
      });
      setResult(payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">
          <span className="block text-muted-foreground">{t("objective")}</span>
          <select
            className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5"
            value={objective}
            onChange={(event) => setObjective(event.target.value)}
          >
            <option value="">{t("any")}</option>
            <option value="fees">fees</option>
            <option value="return_1m">return_1m</option>
            <option value="return_12m">return_12m</option>
            <option value="return_36m">return_36m</option>
            <option value="return_60m">return_60m</option>
            <option value="sharpe">sharpe</option>
            <option value="aum">aum</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-muted-foreground">{t("wrapper")}</span>
          <select
            className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5"
            value={wrapper}
            onChange={(event) => setWrapper(event.target.value)}
          >
            <option value="">{t("any")}</option>
            <option value="comprehensive_pension">comprehensive_pension</option>
            <option value="general_pension">general_pension</option>
            <option value="managers_insurance">managers_insurance</option>
            <option value="study_fund">study_fund</option>
            <option value="investment_provident">investment_provident</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-muted-foreground">{t("risk")}</span>
          <select
            className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5"
            value={risk}
            onChange={(event) => setRisk(event.target.value)}
          >
            <option value="">{t("any")}</option>
            <option value="low">{t("low")}</option>
            <option value="medium">{t("medium")}</option>
            <option value="high">{t("high")}</option>
          </select>
        </label>
        <label className="flex items-end gap-2 text-sm">
          <input
            type="checkbox"
            checked={kosher}
            onChange={(event) => setKosher(event.target.checked)}
          />
          {t("kosher")}
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={run}
          disabled={busy}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {t("run")}
        </button>
        {error ? <span className="text-sm text-destructive">{error}</span> : null}
      </div>
      {result ? (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
          {result.linkOnly ? (
            <p className="text-sm text-muted-foreground">
              {t("linkOnly")}{" "}
              <a
                className="underline"
                href={result.mygemelUrl}
                target="_blank"
                rel="noreferrer noopener"
              >
                {t("openMygemel")}
              </a>
            </p>
          ) : null}
          <h2 className="font-semibold">{t("results")}</h2>
          {result.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noPlaybooks")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="py-1 pe-3">{t("wrapper")}</th>
                    <th className="py-1 pe-3">track</th>
                    <th className="py-1 pe-3">{t("fee")}</th>
                    <th className="py-1 pe-3">1m</th>
                    <th className="py-1 pe-3">12m</th>
                    <th className="py-1">{t("asOf")}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.id} className="border-t border-border/60">
                      <td className="py-1 pe-3">{row.wrapper}</td>
                      <td className="py-1 pe-3">{row.track}</td>
                      <td className="py-1 pe-3 tabular-nums">{row.totalFeePct ?? "—"}</td>
                      <td className="py-1 pe-3 tabular-nums">{row.returns["1"] ?? "—"}</td>
                      <td className="py-1 pe-3 tabular-nums">{row.returns["12"] ?? "—"}</td>
                      <td className="py-1 text-muted-foreground">{row.asOf ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {result.excluded.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              {result.excluded.length} excluded by filters:{" "}
              {[...new Set(result.excluded.map((row) => row.reasonKey))].join(", ")}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
