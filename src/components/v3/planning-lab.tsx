"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatMoney, formatPercent } from "@/lib/money";
import { useLocale, useTranslations } from "next-intl";
import { monteCarlo } from "@penny/core/monte-carlo";
import { projectPension, retirementIncome, severanceEstimate } from "@penny/core/pension";
import { taxCenter, type TaxYear } from "@penny/core/tax";
import { Input } from "@/components/ui/input";
import { QueryState } from "@/components/ui/data-state";
import { getPlanningInputs, savePlanningOverrides, type PlanningInputs } from "@/lib/api";
import { finiteOrZero } from "@/lib/finite";

function NumberField({
  label,
  value,
  onChange,
  suffix,
  min,
  max,
  source,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  min?: number;
  max?: number;
  source?: string;
}) {
  return (
    <label className="grid gap-1 text-xs font-medium text-muted-foreground">
      <span>{label}</span>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          inputMode="decimal"
          value={finiteOrZero(value)}
          min={min}
          max={max}
          onChange={(event) => {
            const raw = Number(event.target.value);
            let next = finiteOrZero(raw);
            if (min !== undefined && next < min) next = min;
            if (max !== undefined && next > max) next = max;
            onChange(next);
          }}
        />
        {suffix ? <span className="text-xs">{suffix}</span> : null}
      </div>
      {min !== undefined && max !== undefined ? (
        <span className="text-xs font-normal text-muted-foreground/70" dir="ltr">
          {min}–{max}
        </span>
      ) : null}
      {source ? (
        <span className="text-xs font-normal text-muted-foreground/80">{source}</span>
      ) : null}
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Section({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{lead}</p>
      </div>
      {children}
    </section>
  );
}

function PlanningEditor({ initial }: { initial: PlanningInputs }) {
  const t = useTranslations("planningLab");
  const locale = useLocale();
  const qc = useQueryClient();
  const money = (value: number) => formatMoney(value, { locale });
  const pct = (value: number) => formatPercent(value, locale);
  const values = initial.values;

  const [salary, setSalary] = useState({ ...values.salary });
  const [selfProfit, setSelfProfit] = useState(values.selfProfit);
  const [rent, setRent] = useState(values.rent);
  const [capital, setCapital] = useState({ ...values.capital });
  const [dividends, setDividends] = useState(values.dividends);
  const [taxYear, setTaxYear] = useState<TaxYear>(2026);
  const [substantialShareholder, setSubstantialShareholder] = useState(false);
  const [pension, setPension] = useState({ ...values.pension });
  const [retirement, setRetirement] = useState({ ...values.retirement });
  const [severance, setSeverance] = useState({ ...values.severance });
  const [simulation, setSimulation] = useState({ ...values.simulation });

  function reset() {
    setSalary({ ...values.salary });
    setSelfProfit(values.selfProfit);
    setRent(values.rent);
    setCapital({ ...values.capital });
    setDividends(values.dividends);
    setPension({ ...values.pension });
    setRetirement({ ...values.retirement });
    setSeverance({ ...values.severance });
    setSimulation({ ...values.simulation });
  }

  const save = useMutation({
    mutationFn: () =>
      savePlanningOverrides({
        salary,
        selfProfit,
        rent,
        capital,
        dividends,
        pension,
        retirement,
        severance,
        simulation,
      }),
    onSuccess: (data) => {
      qc.setQueryData(["v3-planning-inputs"], data);
      toast.success(t("saved"));
    },
    onError: () => toast.error(t("saveFailed")),
  });

  const sourceText = (section: keyof PlanningInputs["sources"]) => {
    const source = initial.sources[section];
    const label = t(`source.${source.source}`);
    return source.asOf ? `${label} · ${source.asOf}` : label;
  };
  const taxSourceParts = [
    sourceText("salary"),
    sourceText("selfProfit"),
    sourceText("rent"),
    sourceText("capital"),
    sourceText("dividends"),
  ];
  const taxSource = [...new Set(taxSourceParts)].join(" · ");

  function resetUnused() {
    reset();
  }

  const tax = useMemo(
    () =>
      taxCenter({
        salary,
        selfEmployment: selfProfit > 0 ? { profitMonthly: selfProfit } : undefined,
        rental: rent > 0 ? { grossMonthly: rent, track: "flat" } : undefined,
        capitalGains:
          capital.proceeds > 0
            ? {
                proceeds: capital.proceeds,
                costBasis: capital.costBasis,
                substantialShareholder,
              }
            : undefined,
        dividends,
        substantialShareholder,
        taxYear,
      }),
    [salary, selfProfit, rent, capital, dividends, substantialShareholder, taxYear],
  );

  const pensionProjection = useMemo(() => projectPension(pension), [pension]);
  const income = useMemo(
    () =>
      retirementIncome({
        pensionBalance: pensionProjection.balance,
        annuityYears: retirement.annuityYears,
        annualReturnPct: pension.annualReturnPct,
        desiredMonthly: retirement.desiredMonthly,
      }),
    [pensionProjection.balance, pension.annualReturnPct, retirement],
  );
  const severanceResult = useMemo(() => severanceEstimate(severance), [severance]);

  // The 5,000-path simulation is the heaviest calculation on the page. Deferring its inputs keeps
  // every keystroke responsive: the fields update immediately and the distribution catches up.
  const deferredSimulation = useDeferredValue(simulation);
  const recalculating = deferredSimulation !== simulation;
  const mc = useMemo(
    () => monteCarlo({ ...deferredSimulation, simulations: 5_000, seed: 42 }),
    [deferredSimulation],
  );

  return (
    <div className="grid gap-6">
      <div className="space-y-2 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{t("scratch")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetUnused}
              className="min-h-10 rounded-xl border border-border bg-background px-4 text-sm font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              {t("reset")}
            </button>
            <button
              type="button"
              onClick={() => save.mutate()}
              disabled={save.isPending}
              className="min-h-10 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {save.isPending ? t("saving") : t("saveOverrides")}
            </button>
          </div>
        </div>
        {initial.missing.length > 0 ? (
          <p className="text-xs text-status-heads-up">
            {t("missing", { fields: initial.missing.join(", ") })}
          </p>
        ) : null}
      </div>
      <Section title={t("tax.title")} lead={t("tax.lead")}>
        <p className="text-xs text-muted-foreground">{taxSource}</p>
        <div
          className={`space-y-1 rounded-xl border px-3 py-2 text-xs ${
            tax.taxPack.provisional
              ? "border-status-heads-up/40 bg-status-heads-up/10 text-status-heads-up"
              : "border-border bg-background text-muted-foreground"
          }`}
          role="note"
        >
          <p>
            {t("tax.packInfo", {
              year: tax.taxPack.year,
              checked: tax.taxPack.checkedOn,
              source: tax.taxPack.source,
            })}
          </p>
          {tax.taxPack.provisional ? <p>{t("tax.provisional")}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1" role="group" aria-label={t("tax.year")}>
            {([2026, 2027] as const).map((year) => (
              <button
                key={year}
                type="button"
                aria-pressed={taxYear === year}
                onClick={() => setTaxYear(year)}
                className={`min-h-10 rounded-xl border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring ${
                  taxYear === year
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background hover:bg-hover"
                }`}
              >
                {year}
              </button>
            ))}
          </div>
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={substantialShareholder}
              onChange={(event) => setSubstantialShareholder(event.target.checked)}
            />
            {t("tax.shareholder")}
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            label={t("tax.salary")}
            value={salary.grossMonthly}
            min={0}
            max={10_000_000}
            onChange={(value) => setSalary({ ...salary, grossMonthly: value })}
          />
          <NumberField
            label={t("tax.creditPoints")}
            value={salary.creditPoints}
            min={0}
            max={10}
            onChange={(value) => setSalary({ ...salary, creditPoints: value })}
          />
          <NumberField
            label={t("tax.pensionPct")}
            value={salary.pensionPct}
            min={0}
            max={100}
            onChange={(value) => setSalary({ ...salary, pensionPct: value })}
            suffix="%"
          />
          <NumberField
            label={t("tax.studyPct")}
            value={salary.studyPct}
            min={0}
            max={100}
            onChange={(value) => setSalary({ ...salary, studyPct: value })}
            suffix="%"
          />
          <NumberField
            label={t("tax.selfProfit")}
            value={selfProfit}
            min={0}
            max={10_000_000}
            onChange={setSelfProfit}
          />
          <NumberField
            label={t("tax.rent")}
            value={rent}
            min={0}
            max={10_000_000}
            onChange={setRent}
          />
          <NumberField
            label={t("tax.proceeds")}
            value={capital.proceeds}
            min={0}
            max={1_000_000_000}
            onChange={(value) => setCapital({ ...capital, proceeds: value })}
          />
          <NumberField
            label={t("tax.cost")}
            value={capital.costBasis}
            min={0}
            max={1_000_000_000}
            onChange={(value) => setCapital({ ...capital, costBasis: value })}
          />
          <NumberField
            label={t("tax.dividends")}
            value={dividends}
            min={0}
            max={1_000_000_000}
            onChange={setDividends}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={t("tax.grossAnnual")} value={money(tax.grossAnnual)} />
          <Stat label={t("tax.totalTax")} value={money(tax.totalTax)} />
          <Stat label={t("tax.netAnnual")} value={money(tax.netAnnual)} />
          <Stat label={t("tax.effectiveRate")} value={pct(tax.effectiveRate)} />
          <Stat label={t("tax.monthlyReserve")} value={money(tax.monthlyTaxReserve)} />
        </div>
        <div className="space-y-1 text-xs">
          <p className="font-medium">{t("tax.forms")}</p>
          <ul className="grid gap-1 sm:grid-cols-2">
            {tax.formsChecklist.map((item) => (
              <li
                key={item.form}
                className={item.relevant ? "text-foreground" : "text-muted-foreground"}
              >
                <span dir="ltr">{item.form}</span> — {t(`tax.form_${item.form}`)}
                {item.relevant ? ` (${t("tax.relevant")})` : ` (${t("tax.notRelevant")})`}
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section title={t("pension.title")} lead={t("pension.lead")}>
        <p className="text-xs text-muted-foreground">
          {sourceText("pension")} · {sourceText("retirement")} · {sourceText("severance")}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            label={t("pension.balance")}
            value={pension.currentBalance}
            min={0}
            max={1_000_000_000}
            onChange={(value) => setPension({ ...pension, currentBalance: value })}
          />
          <NumberField
            label={t("pension.employee")}
            value={pension.employeeMonthly}
            min={0}
            max={1_000_000}
            onChange={(value) => setPension({ ...pension, employeeMonthly: value })}
          />
          <NumberField
            label={t("pension.employer")}
            value={pension.employerMonthly}
            min={0}
            max={1_000_000}
            onChange={(value) => setPension({ ...pension, employerMonthly: value })}
          />
          <NumberField
            label={t("pension.returnPct")}
            value={pension.annualReturnPct}
            min={-20}
            max={30}
            onChange={(value) => setPension({ ...pension, annualReturnPct: value })}
            suffix="%"
          />
          <NumberField
            label={t("pension.feePct")}
            value={pension.annualFeePct}
            min={0}
            max={10}
            onChange={(value) => setPension({ ...pension, annualFeePct: value })}
            suffix="%"
          />
          <NumberField
            label={t("pension.years")}
            value={pension.years}
            min={1}
            max={60}
            onChange={(value) => setPension({ ...pension, years: value })}
          />
          <NumberField
            label={t("pension.desired")}
            value={retirement.desiredMonthly}
            min={0}
            max={1_000_000}
            onChange={(value) => setRetirement({ ...retirement, desiredMonthly: value })}
          />
          <NumberField
            label={t("pension.annuityYears")}
            value={retirement.annuityYears}
            min={1}
            max={50}
            onChange={(value) => setRetirement({ ...retirement, annuityYears: value })}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={t("pension.projectedBalance")} value={money(pensionProjection.balance)} />
          <Stat label={t("pension.contributions")} value={money(pensionProjection.contributions)} />
          <Stat label={t("pension.growth")} value={money(pensionProjection.growth)} />
          <Stat label={t("pension.monthlyPension")} value={money(income.pensionMonthly)} />
          <Stat label={t("pension.totalMonthly")} value={money(income.totalMonthly)} />
          <Stat label={t("pension.gap")} value={money(income.gapMonthly)} />
          <Stat label={t("pension.funded")} value={pct(income.fundedPct)} />
        </div>
        <h3 className="pt-2 text-sm font-semibold">{t("pension.severanceTitle")}</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            label={t("pension.severanceAmount")}
            value={severance.amount}
            min={0}
            max={100_000_000}
            onChange={(value) => setSeverance({ ...severance, amount: value })}
          />
          <NumberField
            label={t("pension.lastSalary")}
            value={severance.lastMonthlySalary}
            min={0}
            max={1_000_000}
            onChange={(value) => setSeverance({ ...severance, lastMonthlySalary: value })}
          />
          <NumberField
            label={t("pension.serviceYears")}
            value={severance.years}
            min={0}
            max={50}
            onChange={(value) => setSeverance({ ...severance, years: value })}
          />
          <NumberField
            label={t("pension.taxRatePct")}
            value={severance.taxRatePct}
            min={0}
            max={100}
            onChange={(value) => setSeverance({ ...severance, taxRatePct: value })}
            suffix="%"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={t("pension.exempt")} value={money(severanceResult.exempt)} />
          <Stat label={t("pension.taxable")} value={money(severanceResult.taxable)} />
          <Stat label={t("pension.tax")} value={money(severanceResult.tax)} />
          <Stat label={t("pension.net")} value={money(severanceResult.net)} />
        </div>
      </Section>

      <Section title={t("monteCarlo.title")} lead={t("monteCarlo.lead")}>
        <p className="text-xs text-muted-foreground">{sourceText("simulation")}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            label={t("monteCarlo.initial")}
            value={simulation.initial}
            min={0}
            max={1_000_000_000}
            onChange={(value) => setSimulation({ ...simulation, initial: value })}
          />
          <NumberField
            label={t("monteCarlo.monthly")}
            value={simulation.monthlyContribution}
            min={0}
            max={1_000_000}
            onChange={(value) => setSimulation({ ...simulation, monthlyContribution: value })}
          />
          <NumberField
            label={t("monteCarlo.years")}
            value={simulation.years}
            min={1}
            max={60}
            onChange={(value) => setSimulation({ ...simulation, years: value })}
          />
          <NumberField
            label={t("monteCarlo.returnPct")}
            value={simulation.expectedAnnualReturnPct}
            min={-20}
            max={30}
            onChange={(value) => setSimulation({ ...simulation, expectedAnnualReturnPct: value })}
            suffix="%"
          />
          <NumberField
            label={t("monteCarlo.volatilityPct")}
            value={simulation.annualVolatilityPct}
            min={0}
            max={80}
            onChange={(value) => setSimulation({ ...simulation, annualVolatilityPct: value })}
            suffix="%"
          />
          <NumberField
            label={t("monteCarlo.goal")}
            value={simulation.goal}
            min={0}
            max={1_000_000_000}
            onChange={(value) => setSimulation({ ...simulation, goal: value })}
          />
          <NumberField
            label={t("monteCarlo.inflationPct")}
            value={simulation.inflationPct}
            min={-5}
            max={20}
            onChange={(value) => setSimulation({ ...simulation, inflationPct: value })}
            suffix="%"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={t("monteCarlo.p10")} value={money(mc.p10)} />
          <Stat label={t("monteCarlo.p50")} value={money(mc.p50)} />
          <Stat label={t("monteCarlo.p90")} value={money(mc.p90)} />
          <Stat label={t("monteCarlo.realP50")} value={money(mc.realP50)} />
          <Stat
            label={t("monteCarlo.goalProbability")}
            value={mc.goalProbability === null ? "—" : pct(mc.goalProbability * 100)}
          />
          <Stat label={t("monteCarlo.deposited")} value={money(mc.deposited)} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-muted-foreground">{t("monteCarlo.note")}</p>
          <p className="text-xs font-medium text-muted-foreground" role="status" aria-live="polite">
            {recalculating ? t("monteCarlo.recalculating") : t("monteCarlo.params")}
          </p>
        </div>
      </Section>
    </div>
  );
}

export function PlanningLab() {
  const query = useQuery({ queryKey: ["v3-planning-inputs"], queryFn: getPlanningInputs });
  if (query.isPending) return <QueryState loading>{null}</QueryState>;
  if (query.isError || !query.data)
    return (
      <QueryState error onRetry={() => void query.refetch()}>
        {null}
      </QueryState>
    );
  return <PlanningEditor key={JSON.stringify(query.data.values)} initial={query.data} />;
}
