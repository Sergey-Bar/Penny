"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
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
import { israelToday, monthKey } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { parseAmount } from "@/lib/quick-add";

/** One line of the form: the amount is typed without a sign, the kind says whether it adds or takes. */
interface Row {
  id: number;
  kind: PayslipLineKind;
  label: string;
  amount: string;
}

const SAMPLE: [PayslipLineKind, string][] = [
  ["gross", "20000"],
  ["tax", "2800"],
  ["national_insurance", "780"],
  ["health", "420"],
  ["pension", "1200"],
  ["study_fund", "500"],
  ["net", "14300"],
];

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

const ADDS = new Set<PayslipLineKind>(["gross", "benefit", "net"]);

export function PayslipDecoder() {
  const t = useTranslations("payslip");
  const locale = useLocale();
  const [month, setMonth] = useState(() => monthKey(israelToday(), -1));
  const [employer, setEmployer] = useState("");
  const [rows, setRows] = useState<Row[]>(() =>
    SAMPLE.map(([kind, amount], id) => ({ id, kind, label: "", amount })),
  );
  const edit = (id: number, change: Partial<Row>) =>
    setRows((all) => all.map((row) => (row.id === id ? { ...row, ...change } : row)));
  const [previous, setPrevious] = useState<Payslip | null>(null);
  const [saved, setSaved] = useState<Payslip | null>(null);

  const lines = rows.flatMap((row): PayslipLine[] => {
    const value = parseAmount(row.amount);
    if (value === null) return [];
    const label = row.label.trim() || t(`kind_${row.kind}`);
    // The kind and the name together say which line it is, so two months can be compared.
    const code = `${row.kind}:${label}`;
    return [{ code, label, amount: ADDS.has(row.kind) ? value : -value, kind: row.kind }];
  });
  const result = parsePayslip({ month, employer, lines });
  const payslip = typeof result === "string" ? null : result;
  const changes = payslip && previous ? comparePayslips(previous, payslip) : null;
  const money = (value: number) => formatMoney(value, { locale, digits: 0 });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <CardShell label={t("input")} className="lg:col-span-2">
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="payslip-month">{t("month")}</Label>
            <Input
              id="payslip-month"
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payslip-employer">{t("employer")}</Label>
            <Input
              id="payslip-employer"
              value={employer}
              onChange={(event) => setEmployer(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-end gap-2">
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
          <fieldset className="mt-2 min-w-0 sm:col-span-3">
            <legend className="mb-2 text-sm font-medium">{t("lines")}</legend>
            <ul className="space-y-3 sm:space-y-2">
              {rows.map((row) => {
                const name = row.label.trim() || t(`kind_${row.kind}`);
                return (
                  <li
                    key={row.id}
                    className="grid grid-cols-[minmax(0,1fr)_4rem_2.75rem] items-center gap-2 sm:grid-cols-[12rem_minmax(0,1fr)_9rem_2.75rem]"
                  >
                    <select
                      aria-label={t("kind")}
                      value={row.kind}
                      onChange={(event) =>
                        edit(row.id, { kind: event.target.value as PayslipLineKind })
                      }
                      className="col-span-2 h-11 min-w-0 rounded-xl border border-input bg-background px-3 text-sm sm:col-span-1"
                    >
                      {KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {t(`kind_${kind}`)}
                        </option>
                      ))}
                    </select>
                    <Input
                      aria-label={t("lineName")}
                      placeholder={t("lineName")}
                      value={row.label}
                      onChange={(event) => edit(row.id, { label: event.target.value })}
                    />
                    <Input
                      aria-label={t("lineAmount", { name })}
                      inputMode="decimal"
                      dir="ltr"
                      className="max-sm:col-span-2"
                      value={row.amount}
                      onChange={(event) => edit(row.id, { amount: event.target.value })}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="max-sm:col-start-3 max-sm:row-start-1"
                      aria-label={t("removeLine", { name })}
                      onClick={() => setRows((all) => all.filter((other) => other.id !== row.id))}
                    >
                      <X className="size-4" aria-hidden />
                    </Button>
                  </li>
                );
              })}
            </ul>
            <Button
              variant="outline"
              className="mt-3"
              onClick={() =>
                setRows((all) => [
                  ...all,
                  {
                    id: Math.max(-1, ...all.map((row) => row.id)) + 1,
                    kind: "deduction",
                    label: "",
                    amount: "",
                  },
                ])
              }
            >
              <Plus className="size-4" aria-hidden />
              {t("addLine")}
            </Button>
          </fieldset>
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
                  <span className="shrink-0 whitespace-nowrap tabular-nums">
                    {money(line.amount)}
                  </span>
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
