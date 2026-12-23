"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";

import { uiText } from "@/content/ui-text";
import { CardShell } from "@/components/home/card-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  creditScoreBand,
  creditUtilization,
  debtSummary,
  debtToIncome,
  emergencyCoverage,
  incomeShock,
  payoffOrder,
  refinanceComparison,
  type Debt,
  type DebtKind,
  type DebtState,
} from "@/lib/debt";
import { formatMoney } from "@/lib/money";

const STORE = "penny.debt.v2";
const KINDS: DebtKind[] = ["card", "overdraft", "installment", "loan", "mortgage"];

const EMPTY = {
  name: "",
  kind: "loan" as DebtKind,
  balance: "",
  apr: "",
  monthlyPayment: "",
  termMonths: "",
  creditLimit: "",
  state: "current" as DebtState,
  guarantor: "",
};

type Draft = typeof EMPTY;

export function DebtCockpit() {
  const t = useTranslations("debt");
  const locale = useLocale();
  const [debts, setDebts] = useState<Debt[]>([]);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [strategy, setStrategy] = useState<"highest_apr" | "smallest_balance">("highest_apr");
  const [refi, setRefi] = useState({ apr: "4.5", months: "120", fees: "2000" });
  const [resilience, setResilience] = useState({
    income: "22000",
    cash: "60000",
    expenses: "15000",
    obligations: "",
    drop: "50",
    score: "",
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORE);
      if (raw) startTransition(() => setDebts(JSON.parse(raw) as Debt[]));
    } catch {
      // A corrupt local draft must not block the page.
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORE, JSON.stringify(debts));
    } catch {
      // Private browsing may refuse storage; the page still works for this visit.
    }
  }, [debts]);

  const summary = useMemo(() => debtSummary(debts), [debts]);
  const utilization = useMemo(() => creditUtilization(debts), [debts]);
  const order = useMemo(() => payoffOrder(debts, strategy), [debts, strategy]);
  const main = order[0] ?? null;
  const coverage = emergencyCoverage(
    Number(resilience.cash) || 0,
    Number(resilience.expenses) || 0,
  );
  const dti = debtToIncome(summary.monthlyPayments, Number(resilience.income) || 0);
  const shock = incomeShock({
    monthlyIncome: Number(resilience.income) || 0,
    dropPct: Number(resilience.drop) || 0,
    monthlyObligations: Number(resilience.obligations) || summary.monthlyPayments,
    cashReserve: Number(resilience.cash) || 0,
  });
  const scoreBand = creditScoreBand(
    resilience.score.trim() === "" ? null : Number(resilience.score),
  );
  const comparison = main
    ? refinanceComparison({
        balance: main.balance,
        currentApr: main.apr,
        currentMonths: main.termMonths ?? 120,
        nextApr: Number(refi.apr) || main.apr,
        nextMonths: Number(refi.months) || 120,
        fees: Number(refi.fees) || 0,
      })
    : null;

  function add() {
    const balance = Number(draft.balance);
    const apr = Number(draft.apr);
    if (!draft.name.trim() || !Number.isFinite(balance) || balance <= 0) return;
    setDebts((current) => [
      ...current,
      {
        id: Date.now(),
        name: draft.name.trim(),
        kind: draft.kind,
        balance,
        apr: Number.isFinite(apr) ? apr : 0,
        monthlyPayment: Number(draft.monthlyPayment) || null,
        termMonths: Number(draft.termMonths) || null,
        creditLimit: Number(draft.creditLimit) || null,
        state: draft.state,
        guarantor: draft.guarantor.trim() || null,
      },
    ]);
    setDraft(EMPTY);
  }

  const money = (value: number) => formatMoney(value, { locale, digits: 0 });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <CardShell label={t("summary")} className="lg:col-span-2">
        <div className="grid grid-cols-2 gap-4 px-4 pb-4 sm:grid-cols-4">
          <div>
            <p className="text-caption text-muted-foreground">{t("total")}</p>
            <p className="text-title tabular-nums">{money(summary.total)}</p>
          </div>
          <div>
            <p className="text-caption text-muted-foreground">{t("weightedApr")}</p>
            <p className="text-title tabular-nums">{summary.weightedApr}%</p>
          </div>
          <div>
            <p className="text-caption text-muted-foreground">{t("monthlyPayments")}</p>
            <p className="text-title tabular-nums">{money(summary.monthlyPayments)}</p>
          </div>
          <div>
            <p className="text-caption text-muted-foreground">{t("utilization")}</p>
            <p className="text-title tabular-nums">
              {utilization.ratio == null ? "—" : `${utilization.ratio}%`}
            </p>
          </div>
        </div>
        {summary.count === 0 && (
          <p className="px-4 pb-4 text-footnote text-muted-foreground">{t("empty")}</p>
        )}
      </CardShell>

      <CardShell label={t("addTitle")}>
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="debt-name">{t("name")}</Label>
            <Input
              id="debt-name"
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="debt-kind">{t("kind")}</Label>
            <Select
              value={draft.kind}
              onValueChange={(value) => setDraft({ ...draft, kind: value as DebtKind })}
            >
              <SelectTrigger id="debt-kind">
                <SelectValue>{(v: DebtKind) => t(`kind_${v}`)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {KINDS.map((kind) => (
                  <SelectItem key={kind} value={kind}>
                    {t(`kind_${kind}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="debt-balance">{t("balance")}</Label>
            <Input
              id="debt-balance"
              inputMode="decimal"
              value={draft.balance}
              onChange={(event) => setDraft({ ...draft, balance: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="debt-apr">{t("apr")}</Label>
            <Input
              id="debt-apr"
              inputMode="decimal"
              value={draft.apr}
              onChange={(event) => setDraft({ ...draft, apr: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="debt-payment">{t("payment")}</Label>
            <Input
              id="debt-payment"
              inputMode="decimal"
              value={draft.monthlyPayment}
              onChange={(event) => setDraft({ ...draft, monthlyPayment: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="debt-term">{t("term")}</Label>
            <Input
              id="debt-term"
              inputMode="numeric"
              value={draft.termMonths}
              onChange={(event) => setDraft({ ...draft, termMonths: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="debt-limit">{t("limit")}</Label>
            <Input
              id="debt-limit"
              inputMode="decimal"
              value={draft.creditLimit}
              onChange={(event) => setDraft({ ...draft, creditLimit: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="debt-state">{t("state")}</Label>
            <Select
              value={draft.state}
              onValueChange={(value) => setDraft({ ...draft, state: value as DebtState })}
            >
              <SelectTrigger id="debt-state">
                <SelectValue>{(v: DebtState) => t(`state_${v}`)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(["current", "default", "settlement"] as const).map((state) => (
                  <SelectItem key={state} value={state}>
                    {t(`state_${state}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="debt-guarantor">{t("guarantor")}</Label>
            <Input
              id="debt-guarantor"
              value={draft.guarantor}
              onChange={(event) => setDraft({ ...draft, guarantor: event.target.value })}
            />
          </div>
          <Button className="sm:col-span-2" onClick={add}>
            <Plus aria-hidden /> {t("add")}
          </Button>
        </div>
      </CardShell>

      <CardShell
        label={t("payoffOrder")}
        action={<span className="text-caption">{t("notAdvice")}</span>}
      >
        <div className="px-4 pb-2">
          <Select value={strategy} onValueChange={(value) => setStrategy(value as typeof strategy)}>
            <SelectTrigger aria-label={t("strategy")}>
              <SelectValue>
                {(v: typeof strategy) => t(v === "highest_apr" ? "highestApr" : "smallestBalance")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="highest_apr">{t("highestApr")}</SelectItem>
              <SelectItem value="smallest_balance">{t("smallestBalance")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <ol className="divide-y divide-border/60 px-4 pb-4">
          {order.map((debt, index) => (
            <li key={debt.id} className="flex items-center justify-between gap-3 py-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className="text-caption text-muted-foreground">{index + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate">{debt.name}</span>
                  <span className="block text-caption text-muted-foreground">
                    {t(`state_${debt.state ?? "current"}`)}
                    {debt.guarantor ? ` · ${t("guarantorShort", { name: debt.guarantor })}` : ""}
                  </span>
                </span>
              </span>
              <span className="flex items-center gap-3">
                <span className="text-caption text-muted-foreground">{debt.apr}%</span>
                <span className="tabular-nums">{money(debt.balance)}</span>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t("remove", { name: debt.name })}
                  onClick={() => setDebts((current) => current.filter((row) => row.id !== debt.id))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </span>
            </li>
          ))}
          {order.length === 0 && (
            <li className="py-2 text-footnote text-muted-foreground">{t("empty")}</li>
          )}
        </ol>
      </CardShell>

      <CardShell label={t("refinance")}>
        {main && comparison ? (
          <div className="grid gap-3 px-4 pb-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="refi-apr">{t("newApr")}</Label>
              <Input
                id="refi-apr"
                inputMode="decimal"
                value={refi.apr}
                onChange={(event) => setRefi({ ...refi, apr: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="refi-months">{t("newTerm")}</Label>
              <Input
                id="refi-months"
                inputMode="numeric"
                value={refi.months}
                onChange={(event) => setRefi({ ...refi, months: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="refi-fees">{t("fees")}</Label>
              <Input
                id="refi-fees"
                inputMode="decimal"
                value={refi.fees}
                onChange={(event) => setRefi({ ...refi, fees: event.target.value })}
              />
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:col-span-3">
              <div>
                <dt className="text-caption text-muted-foreground">{t("currentPayment")}</dt>
                <dd className="tabular-nums">{money(comparison.currentMonthly)}</dd>
              </div>
              <div>
                <dt className="text-caption text-muted-foreground">{t("newPayment")}</dt>
                <dd className="tabular-nums">{money(comparison.nextMonthly)}</dd>
              </div>
              <div>
                <dt className="text-caption text-muted-foreground">{t("monthlySaving")}</dt>
                <dd className="tabular-nums">{money(comparison.monthlySaving)}</dd>
              </div>
              <div>
                <dt className="text-caption text-muted-foreground">{t("breakEven")}</dt>
                <dd className="tabular-nums">
                  {comparison.breakEvenMonths == null ? "—" : comparison.breakEvenMonths}
                </dd>
              </div>
            </dl>
            <p className="text-caption text-muted-foreground sm:col-span-3">{t("estimate")}</p>
          </div>
        ) : (
          <p className="px-4 pb-4 text-footnote text-muted-foreground">{t("refinanceEmpty")}</p>
        )}
      </CardShell>

      <CardShell label={t("resilience")} className="lg:col-span-2">
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="resilience-income">{t("income")}</Label>
            <Input
              id="resilience-income"
              inputMode="decimal"
              value={resilience.income}
              onChange={(event) => setResilience({ ...resilience, income: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="resilience-cash">{t("cash")}</Label>
            <Input
              id="resilience-cash"
              inputMode="decimal"
              value={resilience.cash}
              onChange={(event) => setResilience({ ...resilience, cash: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="resilience-expenses">{t("expenses")}</Label>
            <Input
              id="resilience-expenses"
              inputMode="decimal"
              value={resilience.expenses}
              onChange={(event) => setResilience({ ...resilience, expenses: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="resilience-obligations">{t("obligations")}</Label>
            <Input
              id="resilience-obligations"
              inputMode="decimal"
              placeholder={String(summary.monthlyPayments)}
              value={resilience.obligations}
              onChange={(event) =>
                setResilience({ ...resilience, obligations: event.target.value })
              }
            />
          </div>
          <div>
            <Label htmlFor="resilience-drop">{t("drop")}</Label>
            <Input
              id="resilience-drop"
              inputMode="numeric"
              value={resilience.drop}
              onChange={(event) => setResilience({ ...resilience, drop: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="resilience-score">{t("score")}</Label>
            <Input
              id="resilience-score"
              inputMode="numeric"
              value={resilience.score}
              onChange={(event) => setResilience({ ...resilience, score: event.target.value })}
            />
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:col-span-3 lg:grid-cols-4">
            <div>
              <dt className="text-caption text-muted-foreground">{t("coverage")}</dt>
              <dd className="tabular-nums">
                {coverage.months} · {t(`coverage_${coverage.level}`)}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("dti")}</dt>
              <dd className="tabular-nums">
                {dti.pct == null ? "—" : `${dti.pct}%`} · {t(`dti_${dti.level}`)}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("shock")}</dt>
              <dd className="tabular-nums">
                {money(shock.monthlyGap)} · {shock.coveredMonths}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("credit")}</dt>
              <dd>{t(`credit_${scoreBand.band}`)}</dd>
            </div>
          </dl>
          <p className="text-caption text-muted-foreground sm:col-span-3">
            {uiText(scoreBand.note, locale)}
          </p>
        </div>
      </CardShell>
    </div>
  );
}
