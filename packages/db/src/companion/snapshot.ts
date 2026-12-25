import crypto from "node:crypto";
import { isISODate } from "@penny/core/dates";
import { moneyFromDecimal, subMoney, toDecimalString } from "@penny/core/money";
import type { CompanionAlertKind, CompanionSnapshot } from "@penny/contracts";
import { inWorkspace } from "../client";
import { DomainError } from "../runtime/errors";
import type { SqlClient } from "../runtime/types";
import { countTransactionsNeedingReview, getTodaySummary } from "../repositories/core";

export interface CompanionSnapshotInput {
  from: string;
  to: string;
  now?: Date;
}

function iso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function decimal(value: string | null | undefined): string {
  const text = String(value ?? "0").trim();
  return /^-?\d+(\.\d+)?$/.test(text) ? text : "0";
}

function budgetRemaining(total: string, expense: string): string | null {
  try {
    const totalMoney = moneyFromDecimal(decimal(total), "ILS");
    if (totalMoney.minor <= 0n) return null;
    const expenseMoney = moneyFromDecimal(decimal(expense), "ILS");
    return toDecimalString(subMoney(totalMoney, expenseMoney));
  } catch {
    return null;
  }
}

function emptyAlertKinds(): Record<CompanionAlertKind, number> {
  return {
    budget: 0,
    goals: 0,
    duplicates: 0,
    missing_connection: 0,
    stale_balance: 0,
    refunds: 0,
    card_settlement: 0,
    price: 0,
    other: 0,
  };
}

/** Deterministic content revision; generatedAt is excluded so unchanged data keeps its ETag. */
export function companionRevision(snapshot: Omit<CompanionSnapshot, "revision">): string {
  const content = JSON.stringify({
    schemaVersion: snapshot.schemaVersion,
    dataAsOf: snapshot.dataAsOf,
    sync: snapshot.sync,
    currencyView: snapshot.currencyView,
    month: snapshot.month,
    goals: snapshot.goals,
    alerts: snapshot.alerts,
  });
  return crypto.createHash("sha256").update(content).digest("hex").slice(0, 32);
}

/**
 * Builds the read-only companion snapshot from the canonical Penny summary and budget rules.
 * Only aggregate counts and decimal amounts leave this function; no name, id, description,
 * category, merchant or free text is ever selected or returned.
 */
export async function getCompanionSnapshot(
  client: SqlClient,
  workspaceId: string,
  input: CompanionSnapshotInput,
): Promise<CompanionSnapshot> {
  if (!isISODate(input.from) || !isISODate(input.to) || input.from > input.to) {
    throw new DomainError("Invalid date range", "bad_request", 400);
  }
  const summary = await getTodaySummary(client, workspaceId, { from: input.from, to: input.to });
  const needsReview = await countTransactionsNeedingReview(client, workspaceId);

  const { syncRow, alertCountRow } = await inWorkspace(client, workspaceId, async (tx) => {
    const syncRow = await tx.get<{
      last_success: Date | string | null;
      running: string;
      latest_status: string | null;
    }>(
      `SELECT
         (SELECT max(completed_at) FROM sync_runs
           WHERE workspace_id = $1 AND status = 'completed') AS last_success,
         (SELECT count(*) FROM sync_runs
           WHERE workspace_id = $1 AND status = 'running')::text AS running,
         (SELECT status FROM sync_runs
           WHERE workspace_id = $1 ORDER BY started_at DESC LIMIT 1) AS latest_status`,
      [workspaceId],
    );

    const alertCountRow = await tx.get<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM price_alerts
        WHERE workspace_id = $1 AND active = true AND triggered_at IS NOT NULL`,
      [workspaceId],
    );
    return { syncRow, alertCountRow };
  });

  const byKind = emptyAlertKinds();
  byKind.price = Number.parseInt(alertCountRow?.n ?? "0", 10) || 0;
  byKind.other = needsReview;

  let warning = 0;
  for (const count of Object.values(byKind)) warning += count;
  const alerts = {
    byKind,
    bySeverity: {
      info: 0,
      warning,
      critical: 0,
    },
  };

  const total = decimal(summary.budgetsTotal);
  const remaining = budgetRemaining(total, summary.month.expense);
  const budget =
    remaining === null
      ? null
      : {
          total,
          remaining,
        };

  const byCurrency = Object.entries(summary.netWorthByCurrency ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => {
      const upper = String(currency || "ILS").toUpperCase();
      return {
        amount: decimal(amount),
        currency: /^[A-Z]{3}$/.test(upper) ? upper : "ILS",
      };
    });
  const netWorthAmount = decimal(summary.netWorthByCurrency?.ILS ?? summary.netWorth ?? "0");
  const currencyView = {
    baseCurrency: "ILS" as const,
    netWorth: { amount: netWorthAmount, currency: "ILS" as const },
    byCurrency: byCurrency.length > 0 ? byCurrency : [{ amount: netWorthAmount, currency: "ILS" }],
  };

  const lastSuccessAt = iso(syncRow?.last_success);
  const state: CompanionSnapshot["sync"]["state"] =
    Number(syncRow?.running ?? 0) > 0
      ? "syncing"
      : !lastSuccessAt
        ? "never"
        : syncRow?.latest_status === "failed"
          ? "error"
          : "ok";

  const month = {
    from: summary.month.from,
    to: summary.month.to,
    income: decimal(summary.month.income),
    expense: decimal(summary.month.expense),
    net: decimal(summary.month.net),
    budget,
  };

  const base = {
    schemaVersion: 1 as const,
    generatedAt: (input.now ?? new Date()).toISOString(),
    dataAsOf: summary.asOf || input.to,
    sync: { state, lastSuccessAt },
    currencyView,
    month,
    goals: {
      count: Math.max(0, Math.trunc(Number(summary.goals.count ?? 0))),
      saved: decimal(summary.goals.saved),
      target: decimal(summary.goals.target),
    },
    alerts,
  };
  return { ...base, revision: companionRevision(base) };
}
