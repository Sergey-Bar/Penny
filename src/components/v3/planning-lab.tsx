"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { monteCarlo } from "@penny/core/monte-carlo";
import { projectPension, retirementIncome, severanceEstimate } from "@penny/core/pension";
import { taxCenter } from "@penny/core/tax";
import { Input } from "@/components/ui/input";

function NumberField({
  label,
  value,
  onChange,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
}) {
  return (
    <label className="grid gap-1 text-xs font-medium text-muted-foreground">
      <span>{label}</span>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          inputMode="decimal"
          value={Number.isFinite(value) ? value : 0}
          onChange={(event) => onChange(Number(event.target.value) || 0)}
        />
        {suffix ? <span className="text-xs">{suffix}</span> : null}
      </div>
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

export function PlanningLab() {
  const t = useTranslations("planningLab");
  const locale = useLocale();
  const numberLocale = locale === "he" ? "he-IL" : locale === "ru" ? "ru-RU" : "en-US";
  const money = useMemo(
    () =>
      new Intl.NumberFormat(numberLocale, {
        style: "currency",
        currency: "ILS",
        maximumFractionDigits: 0,
      }),
    [numberLocale],
  );
  const pct = useMemo(
    () => new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 1 }),
    [numberLocale],
  );

  const [salary, setSalary] = useState({
    grossMonthly: 20_000,
    creditPoints: 2.25,
    pensionPct: 6,
    studyPct: 2.5,
  });
  const [selfProfit, setSelfProfit] = useState(0);
  const [rent, setRent] = useState(0);
  const [capital, setCapital] = useState({ proceeds: 0, costBasis: 0 });
  const [dividends, setDividends] = useState(0);

  const tax = useMemo(
    () =>
      taxCenter({
        salary,
        selfEmployment: selfProfit > 0 ? { profitMonthly: selfProfit } : undefined,
        rental: rent > 0 ? { grossMonthly: rent, track: "flat" } : undefined,
        capitalGains:
          capital.proceeds > 0
            ? { proceeds: capital.proceeds, costBasis: capital.costBasis }
            : undefined,
        dividends,
      }),
    [salary, selfProfit, rent, capital, dividends],
  );

  const [pension, setPension] = useState({
    currentBalance: 500_000,
    employeeMonthly: 1_500,
    employerMonthly: 1_500,
    annualReturnPct: 5,
    annualFeePct: 0.5,
    years: 20,
  });
  const [retirement, setRetirement] = useState({ desiredMonthly: 12_000, annuityYears: 20 });
  const [severance, setSeverance] = useState({
    amount: 300_000,
    lastMonthlySalary: 20_000,
    years: 5,
    taxRatePct: 40,
  });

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

  const [simulation, setSimulation] = useState({
    initial: 500_000,
    monthlyContribution: 2_000,
    years: 20,
    expectedAnnualReturnPct: 6,
    annualVolatilityPct: 15,
    goal: 2_000_000,
    inflationPct: 2.5,
  });
  const mc = useMemo(
    () => monteCarlo({ ...simulation, simulations: 5_000, seed: 42 }),
    [simulation],
  );

  return (
    <div className="grid gap-6">
      <Section title={t("tax.title")} lead={t("tax.lead")}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            label={t("tax.salary")}
            value={salary.grossMonthly}
            onChange={(value) => setSalary({ ...salary, grossMonthly: value })}
          />
          <NumberField
            label={t("tax.creditPoints")}
            value={salary.creditPoints}
            onChange={(value) => setSalary({ ...salary, creditPoints: value })}
          />
          <NumberField
            label={t("tax.pensionPct")}
            value={salary.pensionPct}
            onChange={(value) => setSalary({ ...salary, pensionPct: value })}
            suffix="%"
          />
          <NumberField
            label={t("tax.studyPct")}
            value={salary.studyPct}
            onChange={(value) => setSalary({ ...salary, studyPct: value })}
            suffix="%"
          />
          <NumberField label={t("tax.selfProfit")} value={selfProfit} onChange={setSelfProfit} />
          <NumberField label={t("tax.rent")} value={rent} onChange={setRent} />
          <NumberField
            label={t("tax.proceeds")}
            value={capital.proceeds}
            onChange={(value) => setCapital({ ...capital, proceeds: value })}
          />
          <NumberField
            label={t("tax.cost")}
            value={capital.costBasis}
            onChange={(value) => setCapital({ ...capital, costBasis: value })}
          />
          <NumberField label={t("tax.dividends")} value={dividends} onChange={setDividends} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={t("tax.grossAnnual")} value={money.format(tax.grossAnnual)} />
          <Stat label={t("tax.totalTax")} value={money.format(tax.totalTax)} />
          <Stat label={t("tax.netAnnual")} value={money.format(tax.netAnnual)} />
          <Stat label={t("tax.effectiveRate")} value={`${pct.format(tax.effectiveRate)}%`} />
        </div>
      </Section>

      <Section title={t("pension.title")} lead={t("pension.lead")}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            label={t("pension.balance")}
            value={pension.currentBalance}
            onChange={(value) => setPension({ ...pension, currentBalance: value })}
          />
          <NumberField
            label={t("pension.employee")}
            value={pension.employeeMonthly}
            onChange={(value) => setPension({ ...pension, employeeMonthly: value })}
          />
          <NumberField
            label={t("pension.employer")}
            value={pension.employerMonthly}
            onChange={(value) => setPension({ ...pension, employerMonthly: value })}
          />
          <NumberField
            label={t("pension.returnPct")}
            value={pension.annualReturnPct}
            onChange={(value) => setPension({ ...pension, annualReturnPct: value })}
            suffix="%"
          />
          <NumberField
            label={t("pension.feePct")}
            value={pension.annualFeePct}
            onChange={(value) => setPension({ ...pension, annualFeePct: value })}
            suffix="%"
          />
          <NumberField
            label={t("pension.years")}
            value={pension.years}
            onChange={(value) => setPension({ ...pension, years: value })}
          />
          <NumberField
            label={t("pension.desired")}
            value={retirement.desiredMonthly}
            onChange={(value) => setRetirement({ ...retirement, desiredMonthly: value })}
          />
          <NumberField
            label={t("pension.annuityYears")}
            value={retirement.annuityYears}
            onChange={(value) => setRetirement({ ...retirement, annuityYears: value })}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label={t("pension.projectedBalance")}
            value={money.format(pensionProjection.balance)}
          />
          <Stat
            label={t("pension.contributions")}
            value={money.format(pensionProjection.contributions)}
          />
          <Stat label={t("pension.growth")} value={money.format(pensionProjection.growth)} />
          <Stat label={t("pension.monthlyPension")} value={money.format(income.pensionMonthly)} />
          <Stat label={t("pension.totalMonthly")} value={money.format(income.totalMonthly)} />
          <Stat label={t("pension.gap")} value={money.format(income.gapMonthly)} />
          <Stat label={t("pension.funded")} value={`${pct.format(income.fundedPct)}%`} />
        </div>
        <h3 className="pt-2 text-sm font-semibold">{t("pension.severanceTitle")}</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            label={t("pension.severanceAmount")}
            value={severance.amount}
            onChange={(value) => setSeverance({ ...severance, amount: value })}
          />
          <NumberField
            label={t("pension.lastSalary")}
            value={severance.lastMonthlySalary}
            onChange={(value) => setSeverance({ ...severance, lastMonthlySalary: value })}
          />
          <NumberField
            label={t("pension.serviceYears")}
            value={severance.years}
            onChange={(value) => setSeverance({ ...severance, years: value })}
          />
          <NumberField
            label={t("pension.taxRatePct")}
            value={severance.taxRatePct}
            onChange={(value) => setSeverance({ ...severance, taxRatePct: value })}
            suffix="%"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={t("pension.exempt")} value={money.format(severanceResult.exempt)} />
          <Stat label={t("pension.taxable")} value={money.format(severanceResult.taxable)} />
          <Stat label={t("pension.tax")} value={money.format(severanceResult.tax)} />
          <Stat label={t("pension.net")} value={money.format(severanceResult.net)} />
        </div>
      </Section>

      <Section title={t("monteCarlo.title")} lead={t("monteCarlo.lead")}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            label={t("monteCarlo.initial")}
            value={simulation.initial}
            onChange={(value) => setSimulation({ ...simulation, initial: value })}
          />
          <NumberField
            label={t("monteCarlo.monthly")}
            value={simulation.monthlyContribution}
            onChange={(value) => setSimulation({ ...simulation, monthlyContribution: value })}
          />
          <NumberField
            label={t("monteCarlo.years")}
            value={simulation.years}
            onChange={(value) => setSimulation({ ...simulation, years: value })}
          />
          <NumberField
            label={t("monteCarlo.returnPct")}
            value={simulation.expectedAnnualReturnPct}
            onChange={(value) => setSimulation({ ...simulation, expectedAnnualReturnPct: value })}
            suffix="%"
          />
          <NumberField
            label={t("monteCarlo.volatilityPct")}
            value={simulation.annualVolatilityPct}
            onChange={(value) => setSimulation({ ...simulation, annualVolatilityPct: value })}
            suffix="%"
          />
          <NumberField
            label={t("monteCarlo.goal")}
            value={simulation.goal}
            onChange={(value) => setSimulation({ ...simulation, goal: value })}
          />
          <NumberField
            label={t("monteCarlo.inflationPct")}
            value={simulation.inflationPct}
            onChange={(value) => setSimulation({ ...simulation, inflationPct: value })}
            suffix="%"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={t("monteCarlo.p10")} value={money.format(mc.p10)} />
          <Stat label={t("monteCarlo.p50")} value={money.format(mc.p50)} />
          <Stat label={t("monteCarlo.p90")} value={money.format(mc.p90)} />
          <Stat label={t("monteCarlo.realP50")} value={money.format(mc.realP50)} />
          <Stat
            label={t("monteCarlo.goalProbability")}
            value={mc.goalProbability === null ? "—" : `${pct.format(mc.goalProbability * 100)}%`}
          />
          <Stat label={t("monteCarlo.deposited")} value={money.format(mc.deposited)} />
        </div>
        <p className="text-xs text-muted-foreground">{t("monteCarlo.note")}</p>
      </Section>
    </div>
  );
}
