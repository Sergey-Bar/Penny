import "server-only";

import {
  getPlannedForecastData,
  getWorkspaceSetting,
  hasAnyTransaction,
  listAccountBalancesPg,
  listAssetSnapshotsPg,
  listSuggestionAssets,
  setWorkspaceSetting,
  type SqlClient,
} from "@penny/db";
import { activeBudgetPeriodOf, type ActiveBudgetPeriod } from "@/lib/finance-period";
import { defaultHomeStyle, HOME_STYLES, parsePlan, type FinancialPlan } from "@/lib/plan";
import {
  cardTiming,
  plannedPayments,
  type PlannedAccountKind,
  type PlannedCharge,
  type PlannedItem,
  type PlannedStatus,
} from "@/lib/planned";
import { buildPensionHoldings, type PensionHolding } from "@/lib/pension-overview";
import { BANK_PROVIDERS, type Asset, type AssetType } from "@/lib/types";
import { israelToday } from "@/lib/dates";

const PLAN_KEY = "financial_plan";

export async function getPlanPg(client: SqlClient, workspaceId: number): Promise<FinancialPlan> {
  const ws = String(workspaceId);
  const raw = await getWorkspaceSetting(client, ws, PLAN_KEY);
  let stored: unknown = {};
  let corrupt = false;
  try {
    stored = raw ? JSON.parse(raw) : {};
  } catch {
    corrupt = true;
  }
  const plan = parsePlan(stored);
  const has = (HOME_STYLES as readonly unknown[]).includes(
    (stored as { homeStyle?: unknown } | null)?.homeStyle,
  );
  if (!has && !corrupt) {
    const hasTx = await hasAnyTransaction(client, ws);
    plan.homeStyle = defaultHomeStyle(plan.profile.onboarded, hasTx);
    await setWorkspaceSetting(client, ws, PLAN_KEY, JSON.stringify(plan));
  }
  return plan;
}

/** PostgreSQL port of `getPlan` + `activeBudgetPeriod`. */
export async function activeBudgetPeriodPg(
  client: SqlClient,
  workspaceId: number,
  now: string | Date = israelToday(),
  offset = 0,
): Promise<ActiveBudgetPeriod> {
  return activeBudgetPeriodOf(await getPlanPg(client, workspaceId), now, offset);
}

export async function cashReservePg(client: SqlClient, workspaceId: number): Promise<number> {
  const raw = await getWorkspaceSetting(client, String(workspaceId), "cash_reserve");
  const n = Number(raw ?? 0);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export async function plannedPaymentsForForecastPg(
  client: SqlClient,
  workspaceId: number,
  today: string,
  billingDay = 10,
) {
  const data = await getPlannedForecastData(client, String(workspaceId), today);
  const items: PlannedItem[] = data.items.map((item) => ({
    ...item,
    accountKind: item.accountKind as PlannedAccountKind,
    status: item.status as PlannedStatus,
  }));
  const charges: PlannedCharge[] = data.charges;
  const timings = new Map<number, ReturnType<typeof cardTiming> | null>();
  for (const item of items) {
    if (item.accountKind !== "card" || !item.account) {
      timings.set(item.id, null);
      continue;
    }
    const learned = cardTiming(charges, item.account, billingDay);
    const stored = data.cycles.get(item.account);
    timings.set(item.id, stored ? { ...learned, day: stored.chargeDay } : learned);
  }
  return items.flatMap((item) => plannedPayments(item, timings.get(item.id) ?? null));
}

export async function suggestionAssetsPg(client: SqlClient, workspaceId: number): Promise<Asset[]> {
  const rows = await listSuggestionAssets(client, String(workspaceId));
  const balances = await listAccountBalancesPg(client, String(workspaceId));
  const assets: Asset[] = rows.map((row) => {
    const value = row.manualValue;
    const valueIls = value != null && row.currency === "ILS" ? value : null;
    return {
      id: row.id,
      name: row.name,
      type: row.type as AssetType,
      currency: row.currency,
      symbol: row.symbol,
      quantity: row.quantity,
      manualValue: row.manualValue,
      costBasis: row.costBasis,
      costFx: row.costFx,
      liquid: row.liquid,
      note: row.note,
      feeDeposit: row.feeDeposit,
      feeBalance: row.feeBalance,
      monthlyDeposit: row.monthlyDeposit,
      interestRate: row.interestRate,
      monthlyPayment: row.monthlyPayment,
      fundId: row.fundId,
      fundSource: row.fundSource,
      ownershipSharePct: row.ownershipSharePct,
      origin: row.origin as Asset["origin"],
      expiresOn: row.expiresOn,
      city: row.city,
      street: row.street,
      rooms: row.rooms,
      sizeM2: row.sizeM2,
      purchasePrice: row.purchasePrice,
      purchaseMonth: row.purchaseMonth,
      isLiability: row.isLiability,
      details: row.details,
      value,
      valueIls,
      gainIls: null,
      quote: null,
    };
  });
  for (const balance of balances) {
    const bank = BANK_PROVIDERS.find((p) => p.id === balance.provider)?.name ?? balance.provider;
    const overdrawn = balance.balance < 0;
    assets.push({
      id: -balance.id,
      name: `${bank} · ${balance.accountNumber.slice(-4)}`,
      provider: balance.provider,
      accountNumber: balance.accountNumber,
      type: overdrawn ? "credit" : "cash",
      currency: "ILS",
      symbol: null,
      quantity: null,
      manualValue: Math.abs(balance.balance),
      costBasis: null,
      liquid: true,
      note: null,
      feeDeposit: null,
      feeBalance: null,
      monthlyDeposit: null,
      interestRate: null,
      monthlyPayment: null,
      isLiability: overdrawn,
      value: Math.abs(balance.balance),
      valueIls: Math.abs(balance.balance),
      gainIls: null,
      quote: null,
      source: "bank",
      updatedAt: balance.updatedAt,
    });
  }
  return assets;
}

export async function loadPensionHoldingsPg(
  client: SqlClient,
  workspaceId: number,
): Promise<PensionHolding[]> {
  const [rows, snapshots] = await Promise.all([
    listSuggestionAssets(client, String(workspaceId)),
    listAssetSnapshotsPg(client, String(workspaceId)),
  ]);
  return buildPensionHoldings(rows, snapshots, israelToday());
}
