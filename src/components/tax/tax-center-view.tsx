"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { BadgePercent, BookOpenCheck, Plus, ReceiptText, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate } from "@/lib/formatters";
import { formatCurrency } from "@/lib/money";
import { createTaxDividend, createTaxLot, getTaxCenter, sellTaxLots, type TaxLot } from "@/lib/api";

type Tab = "overview" | "lots" | "sales" | "dividends" | "checklist" | "obligations";

const FORMS = [
  { code: "135", key: "form135" },
  { code: "1320", key: "form1320" },
  { code: "1325", key: "form1325" },
  { code: "867", key: "form867" },
  { code: "46", key: "form46" },
  { code: "credit", key: "formCredit" },
] as const;

export function TaxCenterView({ mode = "sqlite" }: { mode?: "sqlite" | "v3" } = {}) {
  const t = useTranslations("tax");
  const locale = useLocale();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("overview");
  const queryKey = ["tax-center", mode];
  const data = useQuery({ queryKey, queryFn: () => getTaxCenter(mode) });
  const needsLedger = tab !== "checklist" && tab !== "obligations";
  const money = (value: number) => formatCurrency(value, "ILS", locale, 0);
  const invalidate = () => qc.invalidateQueries({ queryKey });

  const lotForm = useRefForm({
    name: "",
    symbol: "",
    acquiredAt: "",
    quantity: "",
    costIls: "",
    feesIls: "",
    cpiFactor: "1",
  });
  const saleForm = useRefForm({
    name: "",
    soldAt: "",
    quantity: "",
    proceedsIls: "",
    feesIls: "",
    cpiFactor: "1",
    withholdingPct: "25",
  });
  const dividendForm = useRefForm({ name: "", paidAt: "", grossIls: "", taxWithheldIls: "" });

  const addLot = useMutation({
    mutationFn: () =>
      createTaxLot(
        {
          ...lotForm.values,
          quantity: Number(lotForm.values.quantity),
          costIls: Number(lotForm.values.costIls),
          feesIls: Number(lotForm.values.feesIls || 0),
          cpiFactor: Number(lotForm.values.cpiFactor || 1),
        },
        mode,
      ),
    onSuccess: () => {
      lotForm.reset();
      toast.success(t("lotAdded"));
      void invalidate();
    },
    onError: () => toast.error(t("invalidInput")),
  });
  const sell = useMutation({
    mutationFn: () =>
      sellTaxLots(
        {
          ...saleForm.values,
          quantity: Number(saleForm.values.quantity),
          proceedsIls: Number(saleForm.values.proceedsIls),
          feesIls: Number(saleForm.values.feesIls || 0),
          cpiFactor: Number(saleForm.values.cpiFactor || 1),
          withholdingPct: Number(saleForm.values.withholdingPct || 25),
        },
        mode,
      ),
    onSuccess: (result) => {
      saleForm.reset();
      if (result.unallocated > 0) toast.warning(t("unallocated", { qty: result.unallocated }));
      else toast.success(t("saleAdded"));
      void invalidate();
    },
    onError: () => toast.error(t("invalidInput")),
  });
  const addDividend = useMutation({
    mutationFn: () =>
      createTaxDividend(
        {
          ...dividendForm.values,
          grossIls: Number(dividendForm.values.grossIls),
          taxWithheldIls: Number(dividendForm.values.taxWithheldIls || 0),
        },
        mode,
      ),
    onSuccess: () => {
      dividendForm.reset();
      toast.success(t("dividendAdded"));
      void invalidate();
    },
    onError: () => toast.error(t("invalidInput")),
  });

  const summary = data.data?.summary;
  const lots = data.data?.lots ?? [];
  const sales = data.data?.sales ?? [];
  const dividends = data.data?.dividends ?? [];

  return (
    <div className="space-y-5">
      <div
        className="-mx-4 [scrollbar-width:none] flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
        role="tablist"
        aria-label={t("title")}
      >
        {(
          [
            ["overview", t("tabs.overview")],
            ["lots", t("tabs.lots")],
            ["sales", t("tabs.sales")],
            ["dividends", t("tabs.dividends")],
            ["checklist", t("tabs.checklist")],
            ["obligations", t("tabs.obligations")],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <Button
            key={value}
            role="tab"
            aria-selected={tab === value}
            variant={tab === value ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setTab(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {needsLedger && data.isPending ? (
        <div className="h-40 animate-pulse rounded-2xl bg-muted" role="status" aria-busy="true">
          <span className="sr-only">{t("loading")}</span>
        </div>
      ) : needsLedger && data.isError ? (
        <div className="rounded-3xl bg-card p-6">
          <p className="text-sm text-destructive">{t("loadFailed")}</p>
          <Button variant="outline" className="mt-3" onClick={() => void data.refetch()}>
            {t("retry")}
          </Button>
        </div>
      ) : tab === "obligations" ? (
        <section className="grid gap-3 sm:grid-cols-2" aria-label={t("tabs.obligations")}>
          {[
            { key: "arnona", href: "/calendar" },
            { key: "nationalInsurance", href: "https://www.btl.gov.il" },
            { key: "taxAuthority", href: "https://www.gov.il/he/departments/israel_tax_authority" },
            { key: "documents", href: "/vault" },
            { key: "deadlines", href: "/calendar" },
          ].map((row) => {
            const external = row.href.startsWith("http");
            return (
              <article key={row.key} className="rounded-3xl bg-card p-4">
                <h2 className="font-semibold text-strong">{t(`obligations.${row.key}`)}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(`obligations.${row.key}Body`)}
                </p>
                {external ? (
                  <a
                    href={row.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-3 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t("obligations.open")}
                  </a>
                ) : (
                  <a
                    href={row.href}
                    className="mt-3 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t("obligations.open")}
                  </a>
                )}
              </article>
            );
          })}
          <div className="flex flex-wrap gap-3 text-sm sm:col-span-2">
            <Link
              href="/calculators/tax"
              className="text-primary underline-offset-4 hover:underline"
            >
              {t("obligations.calculators")}
            </Link>
            <Link href="/benefits" className="text-primary underline-offset-4 hover:underline">
              {t("obligations.benefits")}
            </Link>
            <Link href="/vault" className="text-primary underline-offset-4 hover:underline">
              {t("obligations.documents")}
            </Link>
            <Link href="/calendar" className="text-primary underline-offset-4 hover:underline">
              {t("obligations.deadlines")}
            </Link>
          </div>
          <p className="text-caption text-muted-foreground sm:col-span-2">
            {t("obligations.disclaimer")}
          </p>
        </section>
      ) : tab === "overview" && [lots, sales, dividends].every((rows) => !rows.length) ? (
        <EmptyState
          icon={<ReceiptText className="size-8 text-accent-c" />}
          title={t("emptyTitle")}
          body={t("emptyBody")}
          action={<Button onClick={() => setTab("lots")}>{t("addLot")}</Button>}
          secondary={
            <Button variant="ghost" onClick={() => setTab("checklist")}>
              {t("tabs.checklist")}
            </Button>
          }
        />
      ) : tab === "overview" && summary ? (
        <Overview summary={summary} money={money} t={t} />
      ) : tab === "lots" ? (
        <section className="space-y-5">
          <form
            className="grid gap-3 rounded-3xl bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              addLot.mutate();
            }}
          >
            <Field label={t("name")}>
              <Input
                aria-label={t("name")}
                required
                value={lotForm.values.name}
                onChange={(e) => lotForm.set("name", e.target.value)}
                placeholder={t("namePlaceholder")}
              />
            </Field>
            <Field label={t("symbol")}>
              <Input
                aria-label={t("symbol")}
                value={lotForm.values.symbol}
                onChange={(e) => lotForm.set("symbol", e.target.value)}
                placeholder="AAPL"
              />
            </Field>
            <Field label={t("acquiredAt")}>
              <Input
                aria-label={t("acquiredAt")}
                type="date"
                required
                value={lotForm.values.acquiredAt}
                onChange={(e) => lotForm.set("acquiredAt", e.target.value)}
              />
            </Field>
            <Field label={t("quantity")}>
              <Input
                aria-label={t("quantity")}
                type="number"
                min="0"
                step="any"
                required
                value={lotForm.values.quantity}
                onChange={(e) => lotForm.set("quantity", e.target.value)}
              />
            </Field>
            <Field label={t("cost")}>
              <Input
                aria-label={t("cost")}
                type="number"
                min="0"
                step="any"
                required
                value={lotForm.values.costIls}
                onChange={(e) => lotForm.set("costIls", e.target.value)}
              />
            </Field>
            <Field label={t("fees")}>
              <Input
                aria-label={t("fees")}
                type="number"
                min="0"
                step="any"
                value={lotForm.values.feesIls}
                onChange={(e) => lotForm.set("feesIls", e.target.value)}
              />
            </Field>
            <Field label={t("cpiFactor")}>
              <Input
                aria-label={t("cpiFactor")}
                type="number"
                min="0"
                step="any"
                value={lotForm.values.cpiFactor}
                onChange={(e) => lotForm.set("cpiFactor", e.target.value)}
              />
            </Field>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={addLot.isPending}>
                <Plus className="size-4" aria-hidden />
                {t("addLot")}
              </Button>
            </div>
          </form>
          <LotTable lots={lots} money={money} t={t} />
        </section>
      ) : tab === "sales" ? (
        <section className="space-y-5">
          <form
            className="grid gap-3 rounded-3xl bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              sell.mutate();
            }}
          >
            <Field label={t("name")}>
              <Input
                aria-label={t("name")}
                required
                value={saleForm.values.name}
                onChange={(e) => saleForm.set("name", e.target.value)}
                placeholder={t("namePlaceholder")}
              />
            </Field>
            <Field label={t("soldAt")}>
              <Input
                aria-label={t("soldAt")}
                type="date"
                required
                value={saleForm.values.soldAt}
                onChange={(e) => saleForm.set("soldAt", e.target.value)}
              />
            </Field>
            <Field label={t("quantity")}>
              <Input
                aria-label={t("quantity")}
                type="number"
                min="0"
                step="any"
                required
                value={saleForm.values.quantity}
                onChange={(e) => saleForm.set("quantity", e.target.value)}
              />
            </Field>
            <Field label={t("proceeds")}>
              <Input
                aria-label={t("proceeds")}
                type="number"
                min="0"
                step="any"
                required
                value={saleForm.values.proceedsIls}
                onChange={(e) => saleForm.set("proceedsIls", e.target.value)}
              />
            </Field>
            <Field label={t("fees")}>
              <Input
                aria-label={t("fees")}
                type="number"
                min="0"
                step="any"
                value={saleForm.values.feesIls}
                onChange={(e) => saleForm.set("feesIls", e.target.value)}
              />
            </Field>
            <Field label={t("cpiFactor")}>
              <Input
                aria-label={t("cpiFactor")}
                type="number"
                min="0"
                step="any"
                value={saleForm.values.cpiFactor}
                onChange={(e) => saleForm.set("cpiFactor", e.target.value)}
              />
            </Field>
            <Field label={t("withholding")}>
              <Input
                aria-label={t("withholding")}
                type="number"
                min="0"
                max="100"
                step="any"
                value={saleForm.values.withholdingPct}
                onChange={(e) => saleForm.set("withholdingPct", e.target.value)}
              />
            </Field>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={sell.isPending}>
                <BadgePercent className="size-4" aria-hidden />
                {t("recordSale")}
              </Button>
            </div>
          </form>
          <SalesTable sales={sales} money={money} t={t} />
        </section>
      ) : tab === "dividends" ? (
        <section className="space-y-5">
          <form
            className="grid gap-3 rounded-3xl bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              addDividend.mutate();
            }}
          >
            <Field label={t("name")}>
              <Input
                aria-label={t("name")}
                required
                value={dividendForm.values.name}
                onChange={(e) => dividendForm.set("name", e.target.value)}
              />
            </Field>
            <Field label={t("paidAt")}>
              <Input
                aria-label={t("paidAt")}
                type="date"
                required
                value={dividendForm.values.paidAt}
                onChange={(e) => dividendForm.set("paidAt", e.target.value)}
              />
            </Field>
            <Field label={t("gross")}>
              <Input
                aria-label={t("gross")}
                type="number"
                min="0"
                step="any"
                required
                value={dividendForm.values.grossIls}
                onChange={(e) => dividendForm.set("grossIls", e.target.value)}
              />
            </Field>
            <Field label={t("taxWithheld")}>
              <Input
                aria-label={t("taxWithheld")}
                type="number"
                min="0"
                step="any"
                value={dividendForm.values.taxWithheldIls}
                onChange={(e) => dividendForm.set("taxWithheldIls", e.target.value)}
              />
            </Field>
            <div className="flex items-end sm:col-span-2 lg:col-span-4">
              <Button type="submit" disabled={addDividend.isPending}>
                <ReceiptText className="size-4" aria-hidden />
                {t("addDividend")}
              </Button>
            </div>
          </form>
          <DividendTable dividends={dividends} money={money} t={t} />
        </section>
      ) : (
        <Checklist t={t} />
      )}
    </div>
  );
}

function useRefForm<T extends Record<string, string>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  return {
    values,
    set: (key: keyof T, value: string) => setValues((current) => ({ ...current, [key]: value })),
    reset: () => setValues(initial),
  };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      {children}
    </label>
  );
}

function Overview({
  summary,
  money,
  t,
}: {
  summary: import("@/lib/api").TaxSummary;
  money: (value: number) => string;
  t: ReturnType<typeof useTranslations<"tax">>;
}) {
  const cards = [
    { label: t("summary.proceeds"), value: summary.proceeds, Icon: TrendingUp },
    { label: t("summary.gain"), value: summary.gain, Icon: BadgePercent },
    { label: t("summary.realGain"), value: summary.realGain, Icon: BadgePercent },
    { label: t("summary.tax"), value: summary.tax, Icon: ReceiptText },
    { label: t("summary.dividends"), value: summary.dividendsGross, Icon: ReceiptText },
    {
      label: t("summary.remainingCost"),
      value: summary.remainingCost,
      Icon: BookOpenCheck,
    },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ label, value, Icon }) => (
          <section key={label} className="rounded-3xl bg-card p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              <Icon className="size-4" aria-hidden />
              {label}
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-strong">{money(value)}</p>
          </section>
        ))}
      </div>
      <p className="rounded-2xl bg-status-heads-up/10 p-4 text-sm">{t("estimateNote")}</p>
    </div>
  );
}

function LotTable({
  lots,
  money,
  t,
}: {
  lots: TaxLot[];
  money: (value: number) => string;
  t: ReturnType<typeof useTranslations<"tax">>;
}) {
  if (!lots.length) return <p className="px-1 text-sm text-muted-foreground">{t("noLots")}</p>;
  return (
    <div className="overflow-x-auto rounded-3xl bg-card">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-muted text-start text-xs text-muted-foreground">
          <tr>
            <th className="p-3 text-start">{t("name")}</th>
            <th className="p-3 text-start">{t("acquiredAt")}</th>
            <th className="p-3 text-end">{t("quantity")}</th>
            <th className="p-3 text-end">{t("remaining")}</th>
            <th className="p-3 text-end">{t("cost")}</th>
          </tr>
        </thead>
        <tbody>
          {lots.map((lot) => (
            <tr key={lot.id} className="border-t border-border">
              <td className="p-3">
                {lot.name}
                {lot.symbol ? (
                  <span className="ms-2 text-muted-foreground">{lot.symbol}</span>
                ) : null}
              </td>
              <td className="p-3 tabular-nums">{formatDate(lot.acquiredAt)}</td>
              <td className="p-3 text-end tabular-nums">{lot.quantity}</td>
              <td className="p-3 text-end tabular-nums">{lot.remainingQuantity}</td>
              <td className="p-3 text-end tabular-nums">{money(lot.costIls)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SalesTable({
  sales,
  money,
  t,
}: {
  sales: import("@/lib/api").TaxSale[];
  money: (value: number) => string;
  t: ReturnType<typeof useTranslations<"tax">>;
}) {
  if (!sales.length) return <p className="px-1 text-sm text-muted-foreground">{t("noSales")}</p>;
  return (
    <div className="overflow-x-auto rounded-3xl bg-card">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-muted text-start text-xs text-muted-foreground">
          <tr>
            <th className="p-3 text-start">{t("name")}</th>
            <th className="p-3 text-start">{t("soldAt")}</th>
            <th className="p-3 text-end">{t("quantity")}</th>
            <th className="p-3 text-end">{t("proceeds")}</th>
            <th className="p-3 text-end">{t("summary.gain")}</th>
            <th className="p-3 text-end">{t("summary.tax")}</th>
          </tr>
        </thead>
        <tbody>
          {sales.map((sale) => (
            <tr key={sale.id} className="border-t border-border">
              <td className="p-3">{sale.name}</td>
              <td className="p-3 tabular-nums">{formatDate(sale.soldAt)}</td>
              <td className="p-3 text-end tabular-nums">{sale.quantity}</td>
              <td className="p-3 text-end tabular-nums">{money(sale.proceedsIls)}</td>
              <td className="p-3 text-end tabular-nums">{money(sale.gainIls)}</td>
              <td className="p-3 text-end tabular-nums">{money(sale.taxIls)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DividendTable({
  dividends,
  money,
  t,
}: {
  dividends: import("@/lib/api").TaxDividend[];
  money: (value: number) => string;
  t: ReturnType<typeof useTranslations<"tax">>;
}) {
  if (!dividends.length)
    return <p className="px-1 text-sm text-muted-foreground">{t("noDividends")}</p>;
  return (
    <div className="overflow-x-auto rounded-3xl bg-card">
      <table className="w-full min-w-[600px] text-sm">
        <thead className="bg-muted text-start text-xs text-muted-foreground">
          <tr>
            <th className="p-3 text-start">{t("name")}</th>
            <th className="p-3 text-start">{t("paidAt")}</th>
            <th className="p-3 text-end">{t("gross")}</th>
            <th className="p-3 text-end">{t("taxWithheld")}</th>
          </tr>
        </thead>
        <tbody>
          {dividends.map((row) => (
            <tr key={row.id} className="border-t border-border">
              <td className="p-3">{row.name}</td>
              <td className="p-3 tabular-nums">{formatDate(row.paidAt)}</td>
              <td className="p-3 text-end tabular-nums">{money(row.grossIls)}</td>
              <td className="p-3 text-end tabular-nums">{money(row.taxWithheldIls)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Checklist({ t }: { t: ReturnType<typeof useTranslations<"tax">> }) {
  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-card p-5">
        <h2 className="font-semibold text-strong">{t("formsTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("formsHint")}</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {FORMS.map((form) => (
            <li key={form.code} className="rounded-xl bg-muted p-3 text-sm">
              <span className="font-medium">{form.code}</span> — {t(form.key)}
              <span className="block text-caption text-muted-foreground">
                {t("formsYearSource", { year: 2026 })}
              </span>
            </li>
          ))}
        </ul>
        <a
          className="mt-3 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
          href="https://www.gov.il/he/departments/forms"
          target="_blank"
          rel="noreferrer"
        >
          {t("formsLink")}
        </a>
      </section>
      <section className="rounded-3xl bg-card p-5">
        <h2 className="font-semibold text-strong">{t("checklistTitle")}</h2>
        <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-muted-foreground">
          <li>{t("check1")}</li>
          <li>{t("check2")}</li>
          <li>{t("check3")}</li>
          <li>{t("check4")}</li>
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">{t("sourceNote")}</p>
      </section>
    </div>
  );
}
