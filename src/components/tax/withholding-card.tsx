"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CardShell } from "@/components/home/card-shell";
import { Input } from "@/components/ui/input";
import { getWithholding, saveWithholding } from "@/lib/api";

export function WithholdingCard() {
  const t = useTranslations("taxWithholding");
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["withholding"], queryFn: getWithholding });
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [source, setSource] = useState("form106");
  const [kind, setKind] = useState("income_tax");
  const [actual, setActual] = useState("");
  const [estimated, setEstimated] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = query.data?.rows ?? [];
  const records = (query.data?.records ?? []) as Record<string, unknown>[];

  const add = () => {
    const a = Number(actual);
    const e = Number(estimated);
    if (
      !Number.isInteger(Number(year)) ||
      !Number.isFinite(a) ||
      a < 0 ||
      !Number.isFinite(e) ||
      e < 0
    ) {
      toast.error(t("invalid"));
      return;
    }
    const next = [
      ...records,
      {
        id: `${source}-${year}-${kind}-${Date.now()}`,
        year: Number(year),
        source,
        kind,
        actual: a,
        estimated: e,
      },
    ];
    setBusy(true);
    void saveWithholding(next)
      .then(() => {
        setActual("");
        setEstimated("");
        toast.success(t("saved"));
        return qc.invalidateQueries({ queryKey: ["withholding"] });
      })
      .catch(() => toast.error(t("invalid")))
      .finally(() => setBusy(false));
  };

  return (
    <CardShell label={t("title")}>
      <div className="grid gap-3 px-4 pb-4">
        <p className="text-footnote text-muted-foreground">{t("hint")}</p>
        <div className="grid gap-2 sm:grid-cols-5">
          <Input
            value={year}
            onChange={(e) => setYear(e.target.value)}
            inputMode="numeric"
            aria-label={t("year")}
          />
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            aria-label={t("source")}
            className="h-11 rounded-md border border-input bg-background px-2 text-sm"
          >
            {["form106", "bank", "fund", "broker"].map((v) => (
              <option key={v} value={v}>
                {t(`source_${v}`)}
              </option>
            ))}
          </select>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            aria-label={t("kind")}
            className="h-11 rounded-md border border-input bg-background px-2 text-sm"
          >
            {["income_tax", "national_insurance", "health"].map((v) => (
              <option key={v} value={v}>
                {t(`kind_${v}`)}
              </option>
            ))}
          </select>
          <Input
            value={actual}
            onChange={(e) => setActual(e.target.value)}
            inputMode="decimal"
            placeholder={t("actual")}
            aria-label={t("actual")}
          />
          <Input
            value={estimated}
            onChange={(e) => setEstimated(e.target.value)}
            inputMode="decimal"
            placeholder={t("estimated")}
            aria-label={t("estimated")}
          />
        </div>
        <div>
          <button
            type="button"
            disabled={busy}
            onClick={add}
            className="h-9 rounded-md border border-border px-3 text-sm disabled:opacity-50"
          >
            {t("add")}
          </button>
        </div>
        {rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="p-1 text-start">{t("year")}</th>
                  <th className="p-1 text-start">{t("source")}</th>
                  <th className="p-1 text-start">{t("kind")}</th>
                  <th className="p-1 text-end">{t("actual")}</th>
                  <th className="p-1 text-end">{t("estimated")}</th>
                  <th className="p-1 text-end">{t("difference")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-border/60">
                    <td className="p-1">{row.year}</td>
                    <td className="p-1">{t(`source_${row.source}` as "source_form106")}</td>
                    <td className="p-1">{t(`kind_${row.kind}` as "kind_income_tax")}</td>
                    <td className="p-1 text-end tabular-nums">{row.actual}</td>
                    <td className="p-1 text-end tabular-nums">{row.estimated}</td>
                    <td className="p-1 text-end tabular-nums">
                      {row.difference} ({t(row.status)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </CardShell>
  );
}
