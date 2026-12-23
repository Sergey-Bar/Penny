"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { CardShell } from "@/components/home/card-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  comparePayslips,
  depositTotals,
  explainLine,
  parsePayslip,
  type Payslip,
  type PayslipLine,
  type PayslipLineKind,
} from "@/lib/payslip";
import { uiText } from "@/content/ui-text";
import { formatMoney } from "@/lib/money";

const SAMPLE = [
  ["gross", { he: "שכר ברוטו", en: "Salary" }, 20000, "gross"],
  ["tax", { he: "מס הכנסה", en: "Income tax" }, -2800, "tax"],
  ["ni", { he: "ביטוח לאומי", en: "National Insurance" }, -780, "national_insurance"],
  ["health", { he: "ביטוח בריאות", en: "Health" }, -420, "health"],
  ["pension", { he: "פנסיה", en: "Pension" }, -1200, "pension"],
  ["study", { he: "קרן השתלמות", en: "Study fund" }, -500, "study_fund"],
  ["net", { he: "נטו", en: "Net" }, 14300, "net"],
] as const;

/** The example lines, named in the reader's language. */
const sample = (locale: string) =>
  SAMPLE.map(([code, name, amount, kind]) =>
    [code, uiText(name, locale), amount, kind].join(","),
  ).join("\n");

const KINDS: PayslipLineKind[] = [
  "gross",
  "tax",
  "national_insurance",
  "health",
  "pension",
  "study_fund",
  "deduction",
  "benefit",
  "net",
];

function parseLines(text: string): PayslipLine[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const [code, label, amount, kind] = line.split(",").map((part) => part.trim());
      if (!code || !label || !kind || !KINDS.includes(kind as PayslipLineKind)) return [];
      const value = Number(amount);
      if (!Number.isFinite(value)) return [];
      return [{ code, label, amount: value, kind: kind as PayslipLineKind }];
    });
}

export function PayslipDecoder() {
  const t = useTranslations("payslip");
  const locale = useLocale();
  const [month, setMonth] = useState("2026-11");
  const [employer, setEmployer] = useState("");
  const [text, setText] = useState(() => sample(locale));
  const [previous, setPrevious] = useState<Payslip | null>(null);
  const [saved, setSaved] = useState<Payslip | null>(null);

  const result = useMemo(() => {
    const parsed = parsePayslip({ month, employer, lines: parseLines(text) });
    return typeof parsed === "string" ? parsed : parsed;
  }, [month, employer, text]);
  const payslip = typeof result === "string" ? null : result;
  const changes = payslip && previous ? comparePayslips(previous, payslip) : null;
  const money = (value: number) => formatMoney(value, { locale, digits: 0 });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <CardShell label={t("input")} className="lg:col-span-2">
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="payslip-month">{t("month")}</Label>
            <Input
              id="payslip-month"
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="payslip-employer">{t("employer")}</Label>
            <Input
              id="payslip-employer"
              value={employer}
              onChange={(event) => setEmployer(event.target.value)}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button onClick={() => setPrevious(payslip)} disabled={!payslip}>
              {t("useAsPrevious")}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setPrevious(saved);
              }}
              disabled={!saved}
            >
              {t("restorePrevious")}
            </Button>
          </div>
          <div className="sm:col-span-3">
            <Label htmlFor="payslip-lines">{t("lines")}</Label>
            <textarea
              id="payslip-lines"
              rows={8}
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              className="min-h-32 w-full rounded-xl border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
            <p className="mt-1 text-caption text-muted-foreground">{t("linesHint")}</p>
          </div>
        </div>
      </CardShell>

      <CardShell label={t("decoded")}>
        {payslip ? (
          <div className="px-4 pb-4">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-caption text-muted-foreground">{t("gross")}</dt>
                <dd className="tabular-nums">{money(payslip.gross)}</dd>
              </div>
              <div>
                <dt className="text-caption text-muted-foreground">{t("net")}</dt>
                <dd className="tabular-nums">{money(payslip.net)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-caption text-muted-foreground">{t("reconciles")}</dt>
                <dd className={payslip.reconciled ? "text-success" : "text-destructive"}>
                  {payslip.reconciled
                    ? t("reconciled")
                    : t("mismatch", { amount: money(payslip.mismatch) })}
                </dd>
              </div>
            </dl>
            <ul className="mt-3 divide-y divide-border/60">
              {payslip.lines.map((line) => (
                <li key={line.code} className="flex items-start justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate">{line.label}</span>
                    <span className="text-caption text-muted-foreground">
                      {uiText(
                        {
                          he: explainLine(line).explanationHe,
                          en: explainLine(line).explanation,
                        },
                        locale,
                      )}
                    </span>
                  </span>
                  <span className="tabular-nums">{money(line.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="px-4 pb-4 text-footnote text-muted-foreground">
            {typeof result === "string" ? result : null}
          </p>
        )}
      </CardShell>

      <CardShell label={t("compare")}>
        {changes ? (
          <ul className="divide-y divide-border/60 px-4 pb-4">
            {changes.changes.map((change) => (
              <li key={change.code} className="flex items-center justify-between gap-3 py-2">
                <span>{change.label}</span>
                <span className={change.change === 0 ? "tabular-nums" : "tabular-nums font-medium"}>
                  {formatMoney(change.change, { locale, digits: 0, sign: "always" })}
                  {change.changePct == null ? "" : ` (${change.changePct}%)`}
                </span>
              </li>
            ))}
            {changes.significant.length > 0 && (
              <li className="py-2 text-caption text-muted-foreground">
                {t("significant", { count: changes.significant.length })}
              </li>
            )}
          </ul>
        ) : (
          <div className="px-4 pb-4 text-footnote text-muted-foreground">
            <p>{t("compareEmpty")}</p>
            {payslip && (
              <Button
                variant="outline"
                className="mt-2"
                onClick={() => {
                  setSaved(payslip);
                  setPrevious(payslip);
                }}
              >
                {t("saveCurrent")}
              </Button>
            )}
          </div>
        )}
      </CardShell>

      {payslip && (
        <CardShell label={t("deposits")} className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-3 px-4 pb-4 sm:grid-cols-5">
            {Object.entries(depositTotals(payslip)).map(([key, value]) => (
              <div key={key}>
                <p className="text-caption text-muted-foreground">{t(`deposit_${key}`)}</p>
                <p className="tabular-nums">{money(value)}</p>
              </div>
            ))}
          </div>
        </CardShell>
      )}
    </div>
  );
}
