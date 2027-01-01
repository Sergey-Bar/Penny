import "server-only";

import {
  getPipAttentionCounts,
  getPipBudgetData,
  getPipIncomeData,
  getPipSpendingData,
  getPipSyncHealth,
  getPlannedPayload,
  latestPipSyncStartMs,
  listAccountBalancesPg,
  listPipCategories,
  listPipFeeRows,
  listPipGoals,
  listPipPolicies,
  listPipTransactionAccounts,
  listPipWorkspaceIds,
  listRules,
  listSuggestionAssets,
  searchPipTransactions,
} from "@penny/db";
import { activeBudgetPeriodPg } from "@/server/insights/pg";
import { loadInsights } from "@/server/insights/data";
import { isActive } from "@/server/insights/recurring";
import { computeCashAhead } from "@/server/insights/cash-ahead";
import { buildAccountsForecast } from "@/server/insights/accounts-forecast";
import { requireV3Database, v3Database } from "@/server/v3/db";
import * as legacy from "./facts-legacy";
import { israelToday } from "@/server/lib/date-utils";
import { formatMoney, roundCents } from "@/lib/money";
import type { PipLocale, PipMoney } from "@/lib/pip";
import type { AssetsPayload } from "@/lib/types";
import { categoryLabel } from "./labels";

export interface PipFactPeriod {
  from: string;
  to: string;
  label: string;
}

export function money(amount: number, locale: PipLocale): PipMoney {
  const value = roundCents(amount);
  return {
    amount: value,
    minor: Math.round(value * 100),
    currency: "ILS",
    formatted: formatMoney(value, { locale }).replace(/[\u2066\u2069]/g, ""),
  };
}

export function percent(value: number, digits = 0): string {
  return `${(Math.round(value * 10 ** digits) / 10 ** digits).toFixed(digits)}%`;
}

function safeErrorMessage(value: string | null): string | null {
  if (!value) return null;
  return value
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/\d{4,}/g, "••••")
    .slice(0, 160);
}

export async function currentBudgetPeriod(
  workspaceId: number,
  today = israelToday(),
): Promise<PipFactPeriod> {
  if (!v3Database()) return legacy.currentBudgetPeriod(workspaceId, today);
  const active = await activeBudgetPeriodPg(requireV3Database(), workspaceId, today);
  return { from: active.period.from, to: active.period.to, label: active.label };
}

export async function previousBudgetPeriod(
  workspaceId: number,
  today = israelToday(),
): Promise<PipFactPeriod> {
  if (!v3Database()) return legacy.previousBudgetPeriod(workspaceId, today);
  const active = await activeBudgetPeriodPg(requireV3Database(), workspaceId, today, -1);
  return { from: active.period.from, to: active.period.to, label: active.label };
}

export interface AccountsFact {
  asOf: string;
  banks: {
    provider: string;
    account: string;
    balance: PipMoney;
    drift: number | null;
    updatedAt: string;
  }[];
  totalBank: PipMoney;
  cards: { provider: string; account: string; transactions: number }[];
  transactionAccounts: { account: string; kind: "bank" | "card"; transactionCount: number }[];
}

export async function accountsFact(workspaceId: number, locale: PipLocale): Promise<AccountsFact> {
  if (!v3Database()) return legacy.accountsFact(workspaceId, locale);
  const client = requireV3Database();
  const balances = await listAccountBalancesPg(client, String(workspaceId));
  const rows = await listPipTransactionAccounts(client, String(workspaceId));
  const cardHints = new Set(["isracard", "cal", "max", "amex"]);
  return {
    asOf: new Date().toISOString(),
    banks: balances.map((b) => ({
      provider: b.provider,
      account: `••${b.accountNumber.slice(-4)}`,
      balance: money(b.balance, locale),
      drift: b.drift,
      updatedAt: b.updatedAt,
    })),
    totalBank: money(
      balances.reduce((sum, b) => sum + b.balance, 0),
      locale,
    ),
    cards: rows
      .filter((r) => cardHints.has(r.provider))
      .map((r) => ({
        provider: r.provider,
        account: `••${r.account.slice(-4)}`,
        transactions: r.transactionCount,
      })),
    transactionAccounts: rows.map((r) => ({
      account: `••${r.account.slice(-4)}`,
      kind: cardHints.has(r.provider) ? "card" : "bank",
      transactionCount: r.transactionCount,
    })),
  };
}

interface SpendingRow {
  name: string;
  amount: PipMoney;
  share: number;
}

interface MerchantRow {
  merchant: string;
  amount: PipMoney;
  count: number;
}

export interface SpendingFact {
  asOf: string;
  period: PipFactPeriod;
  scope: string | null;
  income: PipMoney;
  spent: PipMoney;
  net: PipMoney;
  transactionCount: number;
  categories: SpendingRow[];
  merchants: MerchantRow[];
}

export async function spendingFact(
  workspaceId: number,
  locale: PipLocale,
  from: string,
  to: string,
  label: string,
  category?: string,
  merchant?: string,
): Promise<SpendingFact> {
  if (!v3Database())
    return legacy.spendingFact(workspaceId, locale, from, to, label, category, merchant);
  const data = await getPipSpendingData(requireV3Database(), String(workspaceId), {
    from,
    to,
    category,
    merchant,
  });
  const scope = category ? categoryLabel(category, locale) : (merchant ?? null);
  const total = Math.max(0, data.spendTotal);
  return {
    asOf: new Date().toISOString(),
    period: { from, to, label },
    scope,
    income: money(scope ? 0 : data.income, locale),
    spent: money(total, locale),
    net: money((scope ? 0 : data.income) - total, locale),
    transactionCount: data.count,
    categories: data.categories.map((r) => ({
      name: categoryLabel(r.name, locale),
      amount: money(r.amount, locale),
      share: total > 0 ? r.amount / total : 0,
    })),
    merchants: data.merchants.map((r) => ({
      merchant: r.merchant,
      amount: money(r.amount, locale),
      count: r.count,
    })),
  };
}

export interface IncomeFact {
  asOf: string;
  monthly: { month: string; amount: PipMoney }[];
  averageMonthly: PipMoney;
  monthsWithIncome: number;
  stability: number;
  largestSourceShare: number;
  sources: { name: string; amount: PipMoney; share: number; count: number }[];
  confidence: "high" | "medium" | "low";
}

export async function incomeFact(workspaceId: number, locale: PipLocale): Promise<IncomeFact> {
  if (!v3Database()) return legacy.incomeFact(workspaceId, locale);
  const data = await getPipIncomeData(requireV3Database(), String(workspaceId));
  const rows = data.monthly;
  const sourceRows = data.sources;
  const amounts = rows.map((r) => r.amount).filter((n) => n > 0);
  const avg = amounts.length ? amounts.reduce((s, n) => s + n, 0) / amounts.length : 0;
  const variance = amounts.length
    ? amounts.reduce((s, n) => s + (n - avg) ** 2, 0) / amounts.length
    : 0;
  const cv = avg > 0 ? Math.sqrt(variance) / avg : 1;
  const total = sourceRows.reduce((s, r) => s + r.amount, 0);
  return {
    asOf: new Date().toISOString(),
    monthly: rows.map((r) => ({ month: r.month, amount: money(r.amount, locale) })),
    averageMonthly: money(avg, locale),
    monthsWithIncome: amounts.length,
    stability: Math.max(0, Math.min(1, 1 - cv)),
    largestSourceShare: total > 0 ? Math.max(...sourceRows.map((r) => r.amount / total)) : 0,
    sources: sourceRows.map((r) => ({
      name: categoryLabel(r.name, locale),
      amount: money(r.amount, locale),
      share: total > 0 ? r.amount / total : 0,
      count: r.count,
    })),
    confidence: amounts.length >= 6 ? "high" : amounts.length >= 3 ? "medium" : "low",
  };
}

interface BudgetLineFact {
  categoryId: number;
  name: string;
  budget: PipMoney;
  spent: PipMoney;
  remaining: PipMoney;
  usedRatio: number;
}

export interface BudgetFact {
  asOf: string;
  period: PipFactPeriod;
  elapsedPercent: number;
  planned: PipMoney;
  spent: PipMoney;
  remaining: PipMoney;
  lines: BudgetLineFact[];
}

export async function budgetFact(workspaceId: number, locale: PipLocale): Promise<BudgetFact> {
  if (!v3Database()) return legacy.budgetFact(workspaceId, locale);
  const period = await currentBudgetPeriod(workspaceId);
  const data = await getPipBudgetData(
    requireV3Database(),
    String(workspaceId),
    period.from,
    period.to,
  );
  const budgets = data.budgets;
  const spentBy = new Map(data.spend.map((r) => [r.categoryId, r.amount]));
  const categories = new Map(data.categories.map((c) => [c.id, c.name]));
  const planned = budgets.reduce((s, b) => s + b.monthlyAmount, 0);
  const spent = [...spentBy.values()].reduce((s, n) => s + n, 0);
  const total = budgetMonthElapsed(period);
  return {
    asOf: new Date().toISOString(),
    period,
    elapsedPercent: total,
    planned: money(planned, locale),
    spent: money(spent, locale),
    remaining: money(planned - spent, locale),
    lines: budgets
      .map((b) => {
        const used = spentBy.get(b.categoryId) ?? 0;
        return {
          categoryId: b.categoryId,
          name: categoryLabel(categories.get(b.categoryId) ?? `#${b.categoryId}`, locale),
          budget: money(b.monthlyAmount, locale),
          spent: money(used, locale),
          remaining: money(b.monthlyAmount - used, locale),
          usedRatio: b.monthlyAmount > 0 ? used / b.monthlyAmount : 0,
        };
      })
      .sort((a, b) => b.usedRatio - a.usedRatio)
      .slice(0, 12),
  };
}

function budgetMonthElapsed(period: PipFactPeriod): number {
  const today = israelToday();
  if (today <= period.from) return 0;
  if (today >= period.to) return 100;
  const from = Date.parse(`${period.from}T12:00:00Z`);
  const to = Date.parse(`${period.to}T12:00:00Z`);
  const now = Date.parse(`${today}T12:00:00Z`);
  return Math.max(0, Math.min(100, Math.round(((now - from) / (to - from)) * 100)));
}

export interface CashFact {
  asOf: string;
  today: string;
  safeToSpend: PipMoney | null;
  bank: PipMoney | null;
  billsDue: PipMoney;
  bankDebitsDue: PipMoney;
  reservedCash: PipMoney;
  salaryExpected: PipMoney;
  until: string;
  daysLeft: number;
  accounts: { provider: string; account: string; balance: PipMoney }[];
}

export async function cashFact(workspaceId: number, locale: PipLocale): Promise<CashFact> {
  if (!v3Database()) return legacy.cashFact(workspaceId, locale);
  const today = israelToday();
  const cash = await computeCashAhead(workspaceId, today);
  return {
    asOf: new Date().toISOString(),
    today,
    safeToSpend: cash.safeToSpend == null ? null : money(cash.safeToSpend, locale),
    bank: cash.bank == null ? null : money(cash.bank, locale),
    billsDue: money(cash.billsDue, locale),
    bankDebitsDue: money(cash.bankDebitsDue ?? 0, locale),
    reservedCash: money(cash.reservedCash ?? 0, locale),
    salaryExpected: money(cash.salaryExpected, locale),
    until: cash.until,
    daysLeft: cash.daysLeft,
    accounts: (cash.accounts ?? []).map((a) => ({
      provider: a.provider,
      account: `••${a.accountNumber.slice(-4)}`,
      balance: money(a.balance, locale),
    })),
  };
}

export interface ForecastFact {
  asOf: string;
  low: { date: string; amount: PipMoney } | null;
  firstNegative: string | null;
  nextPayday: string | null;
  days: { date: string; amount: PipMoney }[];
}

export async function forecastFact(workspaceId: number, locale: PipLocale): Promise<ForecastFact> {
  if (!v3Database()) return legacy.forecastFact(workspaceId, locale);
  const result = await buildAccountsForecast(workspaceId, israelToday());
  if (!result) {
    return {
      asOf: new Date().toISOString(),
      low: null,
      firstNegative: null,
      nextPayday: null,
      days: [],
    };
  }
  const low = result.total.lowest;
  const paydays = result.events
    .filter((e) => e.kind === "income")
    .map((e) => e.date)
    .sort((a, b) => a.localeCompare(b));
  return {
    asOf: new Date().toISOString(),
    low: { date: low.date, amount: money(low.amount, locale) },
    firstNegative: result.total.points.find((p) => p.expected < 0)?.date ?? null,
    nextPayday: paydays.find((d) => d > low.date) ?? null,
    days: result.total.points
      .filter((_, i) => i % 7 === 0)
      .slice(0, 14)
      .map((p) => ({ date: p.date, amount: money(p.expected, locale) })),
  };
}

export interface GoalsFact {
  asOf: string;
  goals: {
    id: number;
    name: string;
    target: PipMoney;
    saved: PipMoney;
    targetDate: string;
    progress: number;
  }[];
  totalTarget: PipMoney;
  totalSaved: PipMoney;
}

export async function goalsFact(workspaceId: number, locale: PipLocale): Promise<GoalsFact> {
  if (!v3Database()) return legacy.goalsFact(workspaceId, locale);
  const goals = await listPipGoals(requireV3Database(), String(workspaceId));
  return {
    asOf: new Date().toISOString(),
    goals: goals.map((g) => ({
      id: g.id,
      name: g.name,
      target: money(g.targetAmount, locale),
      saved: money(g.savedAmount, locale),
      targetDate: g.targetDate,
      progress: g.targetAmount > 0 ? g.savedAmount / g.targetAmount : 0,
    })),
    totalTarget: money(
      goals.reduce((s, g) => s + g.targetAmount, 0),
      locale,
    ),
    totalSaved: money(
      goals.reduce((s, g) => s + g.savedAmount, 0),
      locale,
    ),
  };
}

export interface RecurringFact {
  asOf: string;
  monthlyTotal: PipMoney;
  yearlyTotal: PipMoney;
  items: {
    merchant: string;
    cadence: string;
    monthly: PipMoney;
    lastDate: string;
    priceChange: { from: PipMoney; to: PipMoney; date: string } | null;
  }[];
}

export async function recurringFact(
  workspaceId: number,
  locale: PipLocale,
): Promise<RecurringFact> {
  if (!v3Database()) return legacy.recurringFact(workspaceId, locale);
  const today = israelToday();
  const series = (await loadInsights(workspaceId, today)).series
    .filter((s) => s.status === "suggested" && isActive(s, today))
    .map((s) => {
      const monthly =
        s.cadence === "weekly"
          ? Math.abs(s.expectedAmount) * 4.33
          : s.cadence === "yearly"
            ? Math.abs(s.expectedAmount) / 12
            : Math.abs(s.expectedAmount);
      return { s, monthly };
    })
    .sort((a, b) => b.monthly - a.monthly);
  const total = series.reduce((s, x) => s + x.monthly, 0);
  return {
    asOf: new Date().toISOString(),
    monthlyTotal: money(total, locale),
    yearlyTotal: money(total * 12, locale),
    items: series.slice(0, 12).map(({ s, monthly }) => ({
      merchant: s.merchant,
      cadence: s.cadence,
      monthly: money(monthly, locale),
      lastDate: s.lastDate,
      priceChange: s.priceChange
        ? {
            from: money(Math.abs(s.priceChange.from), locale),
            to: money(Math.abs(s.priceChange.to), locale),
            date: s.priceChange.date,
          }
        : null,
    })),
  };
}

const FUND_TYPES = ["pension", "provident", "study_fund", "fund"];

/**
 * Asset rows valued in shekels. With the Wealth page payload (getAssetsPayload) that means live
 * prices, FX and synced bank balances, so Pip agrees with the Wealth page.
 */
async function wealthRows(workspaceId: number, wealth?: AssetsPayload) {
  if (wealth) return wealth.assets.map((a) => ({ ...a, valueIls: a.valueIls ?? 0 }));
  // Without the Wealth page payload (for example the briefing), values are the manual value or
  // cost basis, with no live price or FX.
  const assets = await listSuggestionAssets(requireV3Database(), String(workspaceId));
  return assets.map((a) => ({
    ...a,
    valueIls: a.manualValue ?? a.costBasis ?? 0,
  }));
}

export interface FeesFact {
  asOf: string;
  last12Months: PipMoney;
  monthlyAverage: PipMoney;
  feeTransactions: { name: string; amount: PipMoney; count: number }[];
  fundFees: {
    name: string;
    value: PipMoney;
    yearlyFee: PipMoney;
    /** Yearly fee on the balance, %. */
    feePercent: number | null;
    /** Fee on each deposit, %: applies to deposits, not to the balance. */
    depositFeePercent: number | null;
  }[];
  yearlyFundFee: PipMoney;
}

export async function feesFact(
  workspaceId: number,
  locale: PipLocale,
  wealth?: AssetsPayload,
): Promise<FeesFact> {
  if (!v3Database()) return legacy.feesFact(workspaceId, locale, wealth);
  const [rows, assets] = await Promise.all([
    listPipFeeRows(requireV3Database(), String(workspaceId)),
    wealthRows(workspaceId, wealth),
  ]);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const funds = assets.filter((a) => FUND_TYPES.includes(a.type));
  const yearlyFees = funds.map(
    (a) =>
      (a.valueIls * (a.feeBalance ?? 0)) / 100 +
      ((a.monthlyDeposit ?? 0) * 12 * (a.feeDeposit ?? 0)) / 100,
  );
  const fundFees = funds.map((a, i) => ({
    name: a.name,
    value: money(a.valueIls, locale),
    yearlyFee: money(yearlyFees[i], locale),
    feePercent: a.feeBalance ?? null,
    depositFeePercent: a.feeDeposit ?? null,
  }));
  return {
    asOf: new Date().toISOString(),
    last12Months: money(total, locale),
    monthlyAverage: money(total / 12, locale),
    feeTransactions: rows.map((r) => ({
      name: categoryLabel(r.name, locale),
      amount: money(r.amount, locale),
      count: r.count,
    })),
    fundFees,
    yearlyFundFee: money(
      yearlyFees.reduce((s, fee) => s + fee, 0),
      locale,
    ),
  };
}

export interface NetWorthFact {
  asOf: string;
  assets: PipMoney;
  liabilities: PipMoney;
  /** Capital gains tax owed if taxable holdings were sold today. */
  deferredTax: PipMoney;
  /** Money lent to people minus money borrowed from them. */
  privateLoans: PipMoney;
  netWorth: PipMoney;
  liquid: PipMoney;
  illiquidShare: number;
  byType: { type: string; amount: PipMoney; count: number }[];
  currency: string;
}

export async function netWorthFact(
  workspaceId: number,
  locale: PipLocale,
  wealth?: AssetsPayload,
): Promise<NetWorthFact> {
  if (!v3Database()) return legacy.netWorthFact(workspaceId, locale, wealth);
  const assets = await wealthRows(workspaceId, wealth);
  const owned = assets.filter((a) => !a.isLiability);
  const debts = assets.filter((a) => a.isLiability);
  const totalAssets = wealth?.totals.assets ?? owned.reduce((s, a) => s + a.valueIls, 0);
  const totalDebts = wealth?.totals.liabilities ?? debts.reduce((s, a) => s + a.valueIls, 0);
  const liquid =
    wealth?.totals.liquid ?? owned.filter((a) => a.liquid).reduce((s, a) => s + a.valueIls, 0);
  const deferredTax = wealth?.totals.deferredTax ?? 0;
  const privateLoans = wealth?.privateLoans?.net ?? 0;
  const byType = new Map<string, { amount: number; count: number }>();
  for (const a of owned) {
    const row = byType.get(a.type) ?? { amount: 0, count: 0 };
    row.amount += a.valueIls;
    row.count += 1;
    byType.set(a.type, row);
  }
  return {
    asOf: new Date().toISOString(),
    assets: money(totalAssets, locale),
    liabilities: money(totalDebts, locale),
    deferredTax: money(deferredTax, locale),
    privateLoans: money(privateLoans, locale),
    netWorth: money(
      wealth?.totals.netWorth ?? totalAssets - totalDebts - deferredTax + privateLoans,
      locale,
    ),
    liquid: money(liquid, locale),
    illiquidShare: totalAssets > 0 ? (totalAssets - liquid) / totalAssets : 0,
    byType: [...byType]
      .map(([type, row]) => ({ type, amount: money(row.amount, locale), count: row.count }))
      .sort((a, b) => b.amount.amount - a.amount.amount),
    currency: "ILS",
  };
}

export interface PensionFact {
  asOf: string;
  value: PipMoney;
  monthlyDeposits: PipMoney;
  products: {
    name: string;
    type: string;
    value: PipMoney;
    /** Yearly fee on the balance, %. */
    feePercent: number | null;
    /** Fee on each deposit, %. */
    depositFeePercent: number | null;
    monthlyDeposit: PipMoney;
  }[];
  averageBalanceFee: number | null;
  confidence: "high" | "medium" | "low";
}

export async function pensionFact(
  workspaceId: number,
  locale: PipLocale,
  wealth?: AssetsPayload,
): Promise<PensionFact> {
  if (!v3Database()) return legacy.pensionFact(workspaceId, locale, wealth);
  const products = (await wealthRows(workspaceId, wealth)).filter((a) =>
    FUND_TYPES.includes(a.type),
  );
  const value = products.reduce((s, a) => s + a.valueIls, 0);
  const deposits = products.reduce((s, a) => s + (a.monthlyDeposit ?? 0), 0);
  const withFee = products.filter((a) => a.feeBalance != null);
  const averageFee = withFee.length
    ? withFee.reduce((s, a) => s + (a.feeBalance ?? 0), 0) / withFee.length
    : null;
  return {
    asOf: new Date().toISOString(),
    value: money(value, locale),
    monthlyDeposits: money(deposits, locale),
    products: products.map((a) => ({
      name: a.name,
      type: a.type,
      value: money(a.valueIls, locale),
      feePercent: a.feeBalance ?? null,
      depositFeePercent: a.feeDeposit ?? null,
      monthlyDeposit: money(a.monthlyDeposit ?? 0, locale),
    })),
    averageBalanceFee: averageFee,
    confidence: products.length >= 3 ? "high" : products.length >= 1 ? "medium" : "low",
  };
}

export interface InsuranceFact {
  asOf: string;
  monthlyPremium: PipMoney;
  yearlyPremium: PipMoney;
  policies: {
    name: string;
    kind: string;
    provider: string | null;
    monthly: PipMoney;
    renewalMonth: string | null;
  }[];
  duplicateKinds: { kind: string; count: number }[];
  missingKinds: string[];
  confidence: "high" | "medium" | "low";
}

export async function insuranceFact(
  workspaceId: number,
  locale: PipLocale,
): Promise<InsuranceFact> {
  if (!v3Database()) return legacy.insuranceFact(workspaceId, locale);
  const policies = await listPipPolicies(requireV3Database(), String(workspaceId));
  const byKind = new Map<string, number>();
  for (const p of policies) byKind.set(p.kind, (byKind.get(p.kind) ?? 0) + 1);
  const monthly = policies.reduce((s, p) => s + p.monthlyPremium, 0);
  const expected = ["health", "life", "disability", "home", "car"];
  return {
    asOf: new Date().toISOString(),
    monthlyPremium: money(monthly, locale),
    yearlyPremium: money(monthly * 12, locale),
    policies: policies.map((p) => ({
      name: p.name,
      kind: p.kind,
      provider: p.provider,
      monthly: money(p.monthlyPremium, locale),
      renewalMonth: p.renewalMonth ?? null,
    })),
    duplicateKinds: [...byKind]
      .filter(([, count]) => count > 1)
      .map(([kind, count]) => ({ kind, count })),
    missingKinds: expected.filter((k) => !byKind.has(k)),
    confidence: policies.length ? "high" : "low",
  };
}

export interface PlannedFact {
  asOf: string;
  plannedCount: number;
  upcoming: PipMoney;
  overdue: number;
  items: {
    id: number;
    description: string;
    amount: PipMoney;
    date: string;
    status: string;
    overdue: boolean;
  }[];
}

export async function plannedFact(workspaceId: number, locale: PipLocale): Promise<PlannedFact> {
  if (!v3Database()) return legacy.plannedFact(workspaceId, locale);
  const payload = await getPlannedPayload(requireV3Database(), String(workspaceId), {
    today: israelToday(),
  });
  return {
    asOf: new Date().toISOString(),
    plannedCount: payload.totals.planned,
    upcoming: money(payload.totals.upcoming, locale),
    overdue: payload.totals.overdue,
    items: payload.items
      .filter((i) => i.status === "planned")
      .slice(0, 12)
      .map((i) => ({
        id: i.id,
        description: i.description,
        amount: money(i.amount, locale),
        date: i.date,
        status: i.status,
        overdue: i.overdue,
      })),
  };
}

export interface InsightsFact {
  asOf: string;
  monthTotal: PipMoney;
  topCategories: { name: string; amount: PipMoney }[];
  anomalies: { type: string; detail: string; amount: PipMoney | null }[];
  installments: { merchant: string; amount: PipMoney; date: string }[];
  subscriptionCount: number;
}

export async function insightsFact(workspaceId: number, locale: PipLocale): Promise<InsightsFact> {
  if (!v3Database()) return legacy.insightsFact(workspaceId, locale);
  const insights = await loadInsights(workspaceId, israelToday());
  return {
    asOf: new Date().toISOString(),
    monthTotal: money(insights.monthTotal, locale),
    topCategories: insights.topCategories.map((c) => ({
      name: c.name,
      amount: money(c.total, locale),
    })),
    anomalies: insights.anomalies.slice(0, 5).map((a) => ({
      type: a.type,
      detail: a.detail,
      amount: a.amount == null ? null : money(Math.abs(a.amount), locale),
    })),
    installments: insights.installments.slice(0, 6).map((p) => ({
      merchant: p.merchant,
      amount: money(p.amount, locale),
      date: p.date,
    })),
    subscriptionCount: insights.series.filter(
      (s) => s.status === "suggested" && isActive(s, israelToday()),
    ).length,
  };
}

export interface SyncFact {
  asOf: string;
  lastAttemptMs: number | null;
  credentials: {
    provider: string;
    status: string;
    lastSyncAt: string | null;
    errorMessage: string | null;
  }[];
}

export async function syncFact(workspaceId: number): Promise<SyncFact> {
  if (!v3Database()) return legacy.syncFact(workspaceId);
  const client = requireV3Database();
  const [workspaceIds, credentials] = await Promise.all([
    listPipWorkspaceIds(client),
    getPipSyncHealth(client, String(workspaceId)),
  ]);
  let lastAttemptMs: number | null = null;
  for (const id of workspaceIds) {
    const candidate = await latestPipSyncStartMs(client, id);
    if (candidate != null && (lastAttemptMs == null || candidate > lastAttemptMs)) {
      lastAttemptMs = candidate;
    }
  }
  return {
    asOf: new Date().toISOString(),
    lastAttemptMs,
    credentials: credentials.map((b) => ({
      provider: b.provider,
      status: b.status,
      lastSyncAt: b.lastSyncAt,
      errorMessage: safeErrorMessage(b.errorMessage),
    })),
  };
}

export interface CategoriesFact {
  asOf: string;
  categories: { id: number; name: string; kind: string; parentId: number | null }[];
}

export async function categoriesFact(workspaceId: number): Promise<CategoriesFact> {
  if (!v3Database()) return legacy.categoriesFact(workspaceId);
  const rows = await listPipCategories(requireV3Database(), String(workspaceId));
  return {
    asOf: new Date().toISOString(),
    categories: rows.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      parentId: c.parentId,
    })),
  };
}

export async function needsAttentionFact(
  workspaceId: number,
): Promise<{ uncategorized: number; lowConfidence: number; flagged: number }> {
  if (!v3Database()) return legacy.needsAttentionFact(workspaceId);
  return getPipAttentionCounts(requireV3Database(), String(workspaceId));
}

export interface RulesFact {
  asOf: string;
  rules: {
    id: number;
    field: string;
    op: string;
    value: string;
    categoryId: number | null;
    kind: string | null;
  }[];
}

export async function rulesFact(workspaceId: number): Promise<RulesFact> {
  if (!v3Database()) return legacy.rulesFact(workspaceId);
  const rules = await listRules(requireV3Database(), String(workspaceId));
  return {
    asOf: new Date().toISOString(),
    rules: rules.map((r) => {
      const first = r.conditions?.[0];
      return {
        id: r.id,
        field: r.field ?? first?.field ?? "merchant",
        op: r.op ?? first?.op ?? "contains",
        value:
          r.value ??
          (Array.isArray(first?.value) ? first.value.join(",") : String(first?.value ?? "")),
        categoryId: r.categoryId ?? r.actions?.setCategory ?? null,
        kind: r.kind ?? r.actions?.setKind ?? null,
      };
    }),
  };
}

export interface TransactionSearchFact {
  asOf: string;
  total: number;
  transactions: {
    id: number;
    date: string;
    description: string;
    amount: PipMoney;
    kind: string;
    category: string | null;
    account: string;
  }[];
}

export async function transactionSearchFact(
  workspaceId: number,
  locale: PipLocale,
  input: {
    from?: string;
    to?: string;
    query?: string;
    category?: string;
    kind?: "expense" | "income" | "transfer";
    limit?: number;
  },
): Promise<TransactionSearchFact> {
  if (!v3Database()) return legacy.transactionSearchFact(workspaceId, locale, input);
  const data = await searchPipTransactions(requireV3Database(), String(workspaceId), input);
  return {
    asOf: new Date().toISOString(),
    total: data.total,
    transactions: data.transactions.map((r) => ({
      id: r.id,
      date: r.date.slice(0, 10),
      description: r.description,
      amount: money(Math.abs(r.amount), locale),
      kind: r.kind,
      category: categoryLabel(r.category, locale),
      account: `••${r.account.slice(-4)}`,
    })),
  };
}
