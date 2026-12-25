"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { fmt, shekels } from "@/lib/money";
import {
  amendment190,
  bracketTax,
  brokerOutcome,
  fundSwitch,
  gemelVsBroker,
  moneyMarket,
  payoffVsInvest,
  rentalYield,
  rentVsBuy,
} from "@/lib/tools";
import { projectBalance } from "@/lib/plan";
import { IL } from "@/lib/il-defaults";
import { CardShell } from "@/components/home/card-shell";
import { Segmented } from "@/components/ui/segmented";
import { Field, ResultRow } from "./fi-shared";
import { useStored } from "./fi-hooks";
import { finiteOrZero } from "@/lib/finite";

type CalcKind = (typeof SIMPLE_CALCS)[number] | "rentBuy" | "a190";
const SIMPLE_CALCS = ["switch", "gemel", "broker", "compound", "payoff", "rental", "mm"] as const;

export function Calculators({ returnPct }: { returnPct: number }) {
  const tt = useTranslations("tools");
  const tRent = useTranslations("rentBuy");
  const tA190 = useTranslations("amendment190");
  const locale = useLocale();
  const [kind, setKind] = useState<CalcKind>("switch");
  const [v, setV] = useStored<Record<string, string>>("fi-tools", {
    balance: "200000",
    monthly: "2000",
    years: "20",
    curDeposit: "1",
    curBalance: "0.8",
    altDeposit: "0",
    altBalance: "0.3",
    initial: "50000",
    inflation: "2",
    gemelFee: "0.65",
    etfFee: "0.1",
    custody: "0",
    invest: "2000",
    trades: "1",
    aTrade: "5",
    aPct: "0",
    aCustody: "0",
    bTrade: "0",
    bPct: "0.1",
    bCustody: "15",
    fee: "0.5",
    lump: "50000",
    loanRate: "5",
    price: "1500000",
    equity: "500000",
    rent: "5000",
    costs: "600",
    mRate: "5",
    mYears: "25",
    amount: "50000",
    mmYield: "4.2",
    mmFee: "0.25",
  });
  const n = (k: string) => {
    const x = Number(v[k]);
    return finiteOrZero(x);
  }; // "1e400" → 0, never Infinity in the text
  const field = (k: string, suffix?: string) => (
    <Field
      key={k}
      id={`tool-${k}`}
      label={tt(`f_${k}`)}
      value={v[k] ?? ""}
      onChange={(x) => setV({ ...v, [k]: x })}
      suffix={suffix}
    />
  );
  const r = returnPct;

  let fields: ReactNode[] = [];
  let result: ReactNode = null;
  if (kind === "switch") {
    fields = [
      field("balance"),
      field("monthly"),
      field("years"),
      field("curDeposit", "%"),
      field("curBalance", "%"),
      field("altDeposit", "%"),
      field("altBalance", "%"),
    ];
    const s = fundSwitch(
      n("balance"),
      n("monthly"),
      n("years"),
      r,
      { depositPct: n("curDeposit"), balancePct: n("curBalance") },
      { depositPct: n("altDeposit"), balancePct: n("altBalance") },
    );
    result = (
      <p className="text-footnote">
        {tt(s.diff >= 0 ? "switchGain" : "switchLoss", {
          amount: shekels(Math.abs(s.diff), locale),
          years: n("years"),
        })}
      </p>
    );
  } else if (kind === "gemel") {
    fields = [
      field("initial"),
      field("monthly"),
      field("years"),
      field("inflation", "%"),
      field("gemelFee", "%"),
      field("etfFee", "%"),
      field("custody"),
    ];
    const g = gemelVsBroker({
      initial: n("initial"),
      monthly: n("monthly"),
      years: n("years"),
      grossReturn: r,
      inflation: n("inflation") / 100,
      gemelFeePct: n("gemelFee"),
      etfFeePct: n("etfFee"),
      custodyMonthly: n("custody"),
    });
    result = (
      <dl className="space-y-2 text-footnote tabular-nums">
        <ResultRow label={tt("gemelLump")} value={shekels(g.gemelLump, locale)} />
        <ResultRow label={tt("gemelAnnuity")} value={shekels(g.gemelAnnuity, locale)} />
        <ResultRow label={tt("brokerNet")} value={shekels(g.broker, locale)} />
        <ResultRow label={tt("deposited")} value={shekels(g.deposited, locale)} />
      </dl>
    );
  } else if (kind === "broker") {
    fields = [
      field("invest"),
      field("trades"),
      field("aTrade"),
      field("aPct", "%"),
      field("aCustody"),
      field("bTrade"),
      field("bPct", "%"),
      field("bCustody"),
    ];
    const a = brokerOutcome(
      { perTrade: n("aTrade"), pct: n("aPct"), custodyMonthly: n("aCustody") },
      n("invest"),
      n("trades"),
      10,
      r,
    );
    const b = brokerOutcome(
      { perTrade: n("bTrade"), pct: n("bPct"), custodyMonthly: n("bCustody") },
      n("invest"),
      n("trades"),
      10,
      r,
    );
    result = (
      <>
        <p className="text-footnote">
          {Math.abs(a.value - b.value) < 1
            ? tt("brokersEqual")
            : tt("brokerWins", {
                name: a.value > b.value ? "A" : "B",
                amount: shekels(Math.abs(a.value - b.value), locale),
              })}
        </p>
        <dl className="mt-2 space-y-2 text-footnote tabular-nums">
          <ResultRow label={tt("brokerFees", { name: "A" })} value={shekels(a.fees, locale)} />
          <ResultRow label={tt("brokerFees", { name: "B" })} value={shekels(b.fees, locale)} />
        </dl>
      </>
    );
  } else if (kind === "compound") {
    fields = [field("initial"), field("monthly"), field("years"), field("fee", "%")];
    const end = projectBalance(n("initial"), n("monthly"), n("years"), r, 0, n("fee"));
    const deposited = n("initial") + n("monthly") * Math.round(n("years") * 12);
    result = (
      <dl className="space-y-2 text-footnote tabular-nums">
        <ResultRow label={tt("endValue", { years: n("years") })} value={shekels(end, locale)} />
        <ResultRow label={tt("deposited")} value={shekels(deposited, locale)} />
        <ResultRow label={tt("growth")} value={shekels(end - deposited, locale)} />
      </dl>
    );
  } else if (kind === "payoff") {
    fields = [field("lump"), field("loanRate", "%"), field("years")];
    const p = payoffVsInvest(n("lump"), n("loanRate") / 100, r, n("years"));
    result = (
      <>
        <p className="text-footnote">
          {tt(p.diff > 0 ? "payoffInvest" : "payoffPrepay", {
            amount: shekels(Math.abs(p.diff), locale),
            years: n("years"),
          })}
        </p>
        <dl className="mt-2 space-y-2 text-footnote tabular-nums">
          <ResultRow label={tt("payoffSaved")} value={shekels(p.saved, locale)} />
          <ResultRow label={tt("payoffEarned")} value={shekels(p.earned, locale)} />
        </dl>
      </>
    );
  } else if (kind === "rental") {
    fields = [
      field("price"),
      field("equity"),
      field("rent"),
      field("costs"),
      field("mRate", "%"),
      field("mYears"),
    ];
    const y = rentalYield({
      price: n("price"),
      equity: n("equity"),
      rent: n("rent"),
      costs: n("costs"),
      rate: n("mRate") / 100,
      years: n("mYears") || 25,
    });
    const pct = (x: number) => `${fmt(x * 100, locale, 1)}%`;
    result = (
      <dl className="space-y-2 text-footnote tabular-nums">
        <ResultRow label={tt("yieldGross")} value={pct(y.gross)} />
        <ResultRow label={tt("yieldNet")} value={pct(y.net)} />
        <ResultRow label={tt("rentPayment")} value={shekels(y.payment, locale)} />
        <ResultRow label={tt("rentCashflow")} value={shekels(y.cashflow, locale)} />
        <ResultRow label={tt("cashOnCash")} value={pct(y.cashOnCash)} />
      </dl>
    );
  } else if (kind === "mm") {
    fields = [
      field("amount"),
      field("years"),
      field("mmYield", "%"),
      field("mmFee", "%"),
      field("inflation", "%"),
    ];
    const m = moneyMarket(n("amount"), n("years"), n("mmYield"), n("mmFee"), n("inflation"));
    result = (
      <p className="text-footnote">
        {tt("mmResult", {
          amount: shekels(m.gain, locale),
          years: n("years"),
          total: shekels(m.net, locale),
        })}
      </p>
    );
  }

  return (
    <CardShell label={tt("calcTitle")} className="lg:col-span-3">
      <Segmented
        label={tt("calcTitle")}
        value={kind}
        onChange={setKind}
        className="flex-wrap"
        options={[
          ...SIMPLE_CALCS.map((k) => ({ value: k, label: tt(`calc_${k}`) })),
          { value: "rentBuy" as const, label: tRent("tab") },
          { value: "a190" as const, label: tA190("tab") },
        ]}
      />
      {kind === "rentBuy" ? (
        <RentVsBuy returnPct={r} />
      ) : kind === "a190" ? (
        <Amendment190 />
      ) : (
        <>
          <p className="mt-3 text-caption text-pretty text-muted-foreground">
            {tt(`calcHint_${kind}`, { ret: fmt(r * 100, locale, 1) })}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">{fields}</div>
          <div className="mt-5" aria-live="polite">
            {result}
          </div>
          <p className="mt-4 text-caption text-muted-foreground">{tt("notAdvice")}</p>
        </>
      )}
    </CardShell>
  );
}

const RENT_FIELDS = [
  "price",
  "down",
  "mortgageRate",
  "mortgageYears",
  "purchaseTax",
  "oneOffs",
  "ownerMonthly",
  "appreciation",
  "rent",
  "rentGrowth",
  "investReturn",
  "years",
] as const;
const RENT_PCT = new Set<string>(["mortgageRate", "appreciation", "rentGrowth", "investReturn"]);

function RentVsBuy({ returnPct }: { returnPct: number }) {
  const t = useTranslations("rentBuy");
  const locale = useLocale();
  const [v, setV] = useStored<Record<(typeof RENT_FIELDS)[number], string>>("fi-rent-buy", {
    price: "2500000",
    down: "750000",
    mortgageRate: String(IL.typicalMortgageRate),
    mortgageYears: "25",
    purchaseTax: "",
    oneOffs: "60000",
    ownerMonthly: "500",
    appreciation: "3",
    rent: "7000",
    rentGrowth: "3",
    investReturn: "",
    years: "15",
  });
  const n = (k: (typeof RENT_FIELDS)[number]) => Number(v[k]) || 0;
  const pct = (k: (typeof RENT_FIELDS)[number]) => n(k) / 100;
  const autoTax = bracketTax(n("price"), IL.purchaseTaxSingleHome);
  const res = rentVsBuy({
    price: n("price"),
    down: n("down"),
    mortgageRate: pct("mortgageRate"),
    mortgageYears: n("mortgageYears") || 25,
    purchaseTax: v.purchaseTax.trim() === "" ? autoTax : n("purchaseTax"),
    oneOffs: n("oneOffs"),
    ownerMonthly: n("ownerMonthly"),
    appreciation: pct("appreciation"),
    rent: n("rent"),
    rentGrowth: pct("rentGrowth"),
    investReturn: v.investReturn.trim() === "" ? returnPct : pct("investReturn"),
    years: Math.min(40, Math.max(1, Math.round(n("years")) || 15)),
  });
  const years = res.yearly.length;
  const placeholders: Partial<Record<string, string>> = {
    purchaseTax: fmt(autoTax, locale),
    investReturn: fmt(returnPct * 100, locale, 1),
  };

  return (
    <>
      <p className="mt-3 text-caption text-pretty text-muted-foreground">{t("hint")}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {RENT_FIELDS.map((k) => (
          <Field
            key={k}
            id={`rb-${k}`}
            label={t(`f_${k}`)}
            value={v[k]}
            placeholder={placeholders[k]}
            onChange={(x) => setV({ ...v, [k]: x })}
            suffix={RENT_PCT.has(k) ? "%" : undefined}
          />
        ))}
      </div>
      <p className="mt-2 text-caption text-pretty text-muted-foreground">
        {t("taxNote", { year: IL.year })}
      </p>
      <div className="mt-5" aria-live="polite">
        <p className="text-footnote font-semibold text-pretty">
          {Math.abs(res.diff) < 1000
            ? t("resultEven", { years })
            : t(res.diff > 0 ? "resultBuy" : "resultRent", {
                years,
                amount: shekels(Math.abs(res.diff), locale),
              })}{" "}
          {res.breakEven != null
            ? t("breakEven", { year: res.breakEven })
            : t("noBreakEven", { years })}
        </p>
        <dl className="mt-3 space-y-2 text-footnote tabular-nums">
          <ResultRow label={t("netBuy", { years })} value={shekels(res.buy, locale)} />
          <ResultRow label={t("netRent", { years })} value={shekels(res.rent, locale)} />
          <ResultRow label={t("monthlyBuy")} value={shekels(res.firstMonth.buy, locale)} />
          <ResultRow label={t("monthlyRent")} value={shekels(res.firstMonth.rent, locale)} />
        </dl>
      </div>
      <p className="mt-4 text-caption text-pretty text-muted-foreground">{t("disclaimer")}</p>
    </>
  );
}

const A190_FIELDS = ["balance", "realGain", "age", "pension", "factor"] as const;

function Amendment190() {
  const t = useTranslations("amendment190");
  const locale = useLocale();
  const [v, setV] = useStored<Record<(typeof A190_FIELDS)[number], string>>("fi-a190", {
    balance: "1000000",
    realGain: "40",
    age: "62",
    pension: "6000",
    factor: "200",
  });
  const n = (k: (typeof A190_FIELDS)[number]) => Number(v[k]) || 0;
  const res = amendment190({
    balance: n("balance"),
    realGainShare: n("realGain") / 100,
    age: n("age"),
    qualifyingPension: n("pension"),
    annuityFactor: n("factor"),
    ...IL.amendment190,
  });

  return (
    <>
      <p className="mt-3 text-caption text-pretty text-muted-foreground">{t("hint")}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {A190_FIELDS.map((k) => (
          <Field
            key={k}
            id={`a190-${k}`}
            label={t(`f_${k}`)}
            value={v[k]}
            onChange={(x) => setV({ ...v, [k]: x })}
            suffix={k === "realGain" ? "%" : undefined}
          />
        ))}
      </div>
      <div className="mt-5" aria-live="polite">
        <p className="text-footnote font-semibold text-pretty">
          {res.eligible
            ? t("resultEligible", {
                monthly: shekels(res.monthly, locale),
                saved: shekels(res.taxSaved, locale),
              })
            : !res.ageOk
              ? t("resultAge", { age: IL.amendment190.minAge })
              : t("resultPension", { min: shekels(IL.amendment190.minQualifyingPension, locale) })}
        </p>
        <dl className="mt-3 space-y-2 text-footnote tabular-nums">
          <ResultRow label={t("monthly")} value={shekels(res.monthly, locale)} />
          <ResultRow label={t("lumpNet")} value={shekels(res.lumpNet, locale)} />
          <ResultRow label={t("taxSaved")} value={shekels(res.taxSaved, locale)} />
        </dl>
      </div>
      <p className="mt-4 text-caption text-pretty text-muted-foreground">
        {t("disclaimer", {
          min: shekels(IL.amendment190.minQualifyingPension, locale),
          year: IL.year,
        })}
      </p>
    </>
  );
}
