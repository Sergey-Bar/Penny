import {
  addMoney,
  money,
  moneyFromDecimal,
  subMoney,
  toDecimalString,
  type Money,
} from "@penny/core/money";
import { DomainError, inWorkspace, type SqlClient } from "../client";

export interface PlanSummary {
  period: string;
  budgetsTotal: string;
  lines: { categoryId: number | null; name: string; color: string | null; amount: string }[];
  goals: { count: number; target: string; saved: string };
}

export async function getPlanSummary(
  client: SqlClient,
  workspaceId: string,
  period: string,
): Promise<PlanSummary> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const budgets = await tx.get<{ total: string | null }>(
      "SELECT COALESCE(SUM(monthly_amount), 0)::text AS total FROM budgets WHERE workspace_id = $1",
      [workspaceId],
    );
    const lines = await tx.all<{
      category_id: string | null;
      name: string | null;
      color: string | null;
      amount: string | null;
    }>(
      `SELECT bl.category_id::text AS category_id, c.name, c.color,
              (bl.base_amount + bl.carry_in + bl.moves)::text AS amount
         FROM budget_lines bl
         LEFT JOIN categories c ON c.workspace_id = bl.workspace_id AND c.id = bl.category_id
        WHERE bl.workspace_id = $1 AND bl.period = $2
        ORDER BY c.name NULLS LAST`,
      [workspaceId, period],
    );
    const goals = await tx.get<{ count: string; target: string | null; saved: string | null }>(
      `SELECT COUNT(*)::text AS count, COALESCE(SUM(target_amount), 0)::text AS target,
              COALESCE(SUM(saved_amount), 0)::text AS saved
         FROM goals WHERE workspace_id = $1`,
      [workspaceId],
    );
    return {
      period,
      budgetsTotal: budgets?.total ?? "0",
      lines: lines.map((line) => ({
        categoryId: line.category_id === null ? null : Number(line.category_id),
        name: line.name ?? "Uncategorized",
        color: line.color,
        amount: line.amount ?? "0",
      })),
      goals: {
        count: Number(goals?.count ?? 0),
        target: goals?.target ?? "0",
        saved: goals?.saved ?? "0",
      },
    };
  });
}

export interface WealthSummary {
  accounts: string;
  assets: string;
  liabilities: string;
  netWorth: string;
  /** Exact per-currency account totals; netWorth is the ILS bucket and never mixes currencies. */
  byCurrency?: Record<string, string>;
  holdings: number;
  topAssets: { id: number; name: string; type: string; value: string }[];
}

function wealthMoney(value: string | null | undefined, currency: string): Money {
  try {
    return moneyFromDecimal(value ?? "0", currency);
  } catch (error) {
    if (error instanceof Error && error.name === "MoneyError") {
      throw new DomainError(error.message, (error as { code?: string }).code ?? "bad_money", 400);
    }
    throw error;
  }
}

export async function getWealthSummary(
  client: SqlClient,
  workspaceId: string,
): Promise<WealthSummary> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const accountRows = await tx.all<{ currency: string; total: string | null }>(
      `SELECT UPPER(COALESCE(a.currency, 'ILS')) AS currency,
              COALESCE(SUM(
                COALESCE(
                  b.balance,
                  (SELECT COALESCE(SUM(t.charged_amount), 0)
                     FROM transactions t
                    WHERE t.workspace_id = a.workspace_id AND t.account_number = a.number
                      AND t.status = 'completed' AND NOT t.is_excluded AND t.deleted_at IS NULL
                      AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = UPPER(COALESCE(a.currency, 'ILS')))
                )
              ), 0)::text AS total
         FROM accounts a
         LEFT JOIN LATERAL (
           SELECT balance FROM account_balances
            WHERE workspace_id = a.workspace_id AND account_number = a.number
            ORDER BY as_of DESC NULLS LAST, updated_at DESC LIMIT 1
         ) b ON true
        WHERE a.workspace_id = $1 AND NOT a.archived
        GROUP BY UPPER(COALESCE(a.currency, 'ILS'))`,
      [workspaceId],
    );
    const assets = await tx.get<{ total: string | null; liabilities: string | null }>(
      `SELECT COALESCE(SUM(CASE WHEN NOT is_liability AND UPPER(COALESCE(currency, 'ILS')) = 'ILS' THEN manual_value ELSE 0 END), 0)::text AS total,
              COALESCE(SUM(CASE WHEN is_liability AND UPPER(COALESCE(currency, 'ILS')) = 'ILS' THEN manual_value ELSE 0 END), 0)::text AS liabilities
         FROM assets WHERE workspace_id = $1`,
      [workspaceId],
    );
    const holdings = await tx.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM holding_trades WHERE workspace_id = $1",
      [workspaceId],
    );
    const top = await tx.all<{ id: string; name: string; type: string; value: string | null }>(
      `SELECT id::text AS id, name, type, manual_value::text AS value
         FROM assets WHERE workspace_id = $1 AND NOT is_liability
        ORDER BY manual_value DESC NULLS LAST LIMIT 5`,
      [workspaceId],
    );
    const totals = new Map<string, Money>();
    totals.set("ILS", money("ILS", 0n));
    for (const row of accountRows) {
      const currency = (row.currency || "ILS").toUpperCase();
      const value = wealthMoney(row.total, currency);
      const current = totals.get(currency);
      totals.set(currency, current ? addMoney(current, value) : value);
    }
    const ils = totals.get("ILS") ?? money("ILS", 0n);
    const assetMoney = wealthMoney(assets?.total, "ILS");
    const liabilityMoney = wealthMoney(assets?.liabilities, "ILS");
    const netWorth = subMoney(addMoney(ils, assetMoney), liabilityMoney);
    const byCurrency: Record<string, string> = {};
    for (const [currency, value] of [...totals.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      byCurrency[currency] =
        currency === "ILS" ? toDecimalString(netWorth) : toDecimalString(value);
    }
    return {
      accounts: toDecimalString(ils),
      assets: toDecimalString(assetMoney),
      liabilities: toDecimalString(liabilityMoney),
      netWorth: toDecimalString(netWorth),
      byCurrency,
      holdings: Number(holdings?.n ?? 0),
      topAssets: top.map((asset) => ({
        id: Number(asset.id),
        name: asset.name,
        type: asset.type,
        value: asset.value ?? "0",
      })),
    };
  });
}

export interface ObligationsSummary {
  lent: string;
  borrowed: string;
  insuranceMonthly: string;
  insuranceCount: number;
  commitmentsMonthly: string;
  commitmentsCount: number;
  planned: string;
  periodicMonthly: string;
}

export async function getObligationsSummary(
  client: SqlClient,
  workspaceId: string,
): Promise<ObligationsSummary> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const loans = await tx.all<{ direction: string; total: string | null }>(
      `SELECT direction, COALESCE(SUM(principal), 0)::text AS total
         FROM person_loans WHERE workspace_id = $1 GROUP BY direction`,
      [workspaceId],
    );
    const insurance = await tx.get<{ total: string | null; count: string }>(
      `SELECT COALESCE(SUM(monthly_premium), 0)::text AS total, COUNT(*)::text AS count
         FROM insurance_policies WHERE workspace_id = $1 AND NOT archived`,
      [workspaceId],
    );
    const commitments = await tx.get<{ total: string | null; count: string }>(
      `SELECT COALESCE(SUM(amount), 0)::text AS total, COUNT(*)::text AS count
         FROM commitments WHERE workspace_id = $1 AND status <> 'cancelled'`,
      [workspaceId],
    );
    const planned = await tx.get<{ total: string | null }>(
      `SELECT COALESCE(SUM(amount), 0)::text AS total FROM planned_items
        WHERE workspace_id = $1 AND status = 'planned'`,
      [workspaceId],
    );
    const periodic = await tx.get<{ total: string | null }>(
      `SELECT COALESCE(SUM(CASE WHEN every_months > 0 THEN amount / every_months ELSE amount END), 0)::text AS total
         FROM periodic_expenses WHERE workspace_id = $1`,
      [workspaceId],
    );
    const lent = loans.find((loan) => loan.direction === "lent")?.total ?? "0";
    const borrowed = loans.find((loan) => loan.direction === "borrowed")?.total ?? "0";
    return {
      lent,
      borrowed,
      insuranceMonthly: insurance?.total ?? "0",
      insuranceCount: Number(insurance?.count ?? 0),
      commitmentsMonthly: commitments?.total ?? "0",
      commitmentsCount: Number(commitments?.count ?? 0),
      planned: planned?.total ?? "0",
      periodicMonthly: periodic?.total ?? "0",
    };
  });
}

export interface HouseholdSummary {
  profiles: { id: number; name: string; emoji: string | null; color: string | null }[];
  members: number;
}

export async function getHouseholdSummary(
  client: SqlClient,
  workspaceId: string,
): Promise<HouseholdSummary> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const profiles = await tx.all<{
      id: string;
      name: string;
      avatar_emoji: string | null;
      avatar_color: string | null;
    }>(
      `SELECT id::text AS id, name, avatar_emoji, avatar_color
         FROM profiles WHERE workspace_id = $1 ORDER BY id`,
      [workspaceId],
    );
    const members = await tx.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM workspace_members WHERE workspace_id = $1",
      [workspaceId],
    );
    return {
      profiles: profiles.map((profile) => ({
        id: Number(profile.id),
        name: profile.name,
        emoji: profile.avatar_emoji,
        color: profile.avatar_color,
      })),
      members: Number(members?.n ?? 0),
    };
  });
}

export interface PipSummary {
  threads: number;
  lastThreadAt: string | null;
  lastBriefingAt: string | null;
  lastBriefingStatus: string | null;
}

export async function getPipSummary(client: SqlClient, workspaceId: string): Promise<PipSummary> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const threads = await tx.get<{ n: string; last: string | null }>(
      `SELECT COUNT(*)::text AS n, MAX(last_message_at)::text AS last
         FROM pip_threads WHERE workspace_id = $1`,
      [workspaceId],
    );
    const briefing = await tx.get<{ as_of: string | null; status: string | null }>(
      `SELECT as_of::text AS as_of, status FROM pip_briefings
        WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [workspaceId],
    );
    return {
      threads: Number(threads?.n ?? 0),
      lastThreadAt: threads?.last ?? null,
      lastBriefingAt: briefing?.as_of ?? null,
      lastBriefingStatus: briefing?.status ?? null,
    };
  });
}
