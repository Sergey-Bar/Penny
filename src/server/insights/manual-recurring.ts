import "server-only";

import { inWorkspace, type SqlClient } from "@penny/db";
import { addDays, israelToday } from "@/server/lib/date-utils";
import { isISODate } from "@penny/core/dates";
import type { Cadence, Series } from "./recurring";

export interface ManualItem {
  id: number;
  name: string;
  account: string;
  currency: string;
  cadence: Cadence;
  /** Override; null = the mean of the attached charges. */
  amount: number | null;
  /** Override; null = the day of the latest attached charge. */
  dayOfMonth: number | null;
  startDate: string;
}
export interface AttachedTxn {
  id: number;
  date: string;
  amount: number;
  description: string;
  account?: string | null;
}

const CADENCES: Cadence[] = ["weekly", "monthly", "yearly"];

/** A manual item as a Series the forecasts already understand; always "suggested", since the person vouched for it. */
export function buildManualSeries(
  item: ManualItem,
  attached: AttachedTxn[],
): Series & { manualId: number } {
  const sorted = [...attached].sort((a, b) => a.date.localeCompare(b.date));
  let lastDate = sorted.length ? sorted[sorted.length - 1].date.slice(0, 10) : item.startDate;
  if (item.dayOfMonth && item.cadence !== "weekly") {
    const [y, m] = lastDate.split("-").map(Number);
    const monthDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
    lastDate = `${lastDate.slice(0, 8)}${String(Math.min(item.dayOfMonth, monthDays)).padStart(2, "0")}`;
  }
  const mean = sorted.length
    ? sorted.reduce((s, t) => s + Math.abs(t.amount), 0) / sorted.length
    : 0;
  return {
    manualId: item.id,
    merchant: item.name,
    account: item.account,
    currency: item.currency,
    cadence: item.cadence,
    expectedAmount: item.amount ?? mean,
    occurrences: sorted.length,
    lastDate,
    status: "suggested",
  };
}

export class ManualRecurringError extends Error {}

type Input = {
  name?: unknown;
  account?: unknown;
  cadence?: unknown;
  amount?: unknown;
  dayOfMonth?: unknown;
  startDate?: unknown;
};

function clean(input: Input, partial: boolean) {
  const out: Record<string, string | number | null> = {};
  if (input.name !== undefined || !partial) {
    if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 80)
      throw new ManualRecurringError("Name is required");
    out.name = input.name.trim();
  }
  if (input.account !== undefined) {
    if (input.account !== null && typeof input.account !== "string")
      throw new ManualRecurringError("Invalid account");
    out.account = ((input.account as string | null) ?? "").slice(0, 40);
  }
  if (input.cadence !== undefined || !partial) {
    if (!CADENCES.includes(input.cadence as Cadence))
      throw new ManualRecurringError("Invalid cadence");
    out.cadence = input.cadence as string;
  }
  if (input.amount !== undefined) {
    if (
      input.amount !== null &&
      (typeof input.amount !== "number" || !Number.isFinite(input.amount) || input.amount <= 0)
    )
      throw new ManualRecurringError("Amount must be positive");
    out.amount = input.amount as number | null;
  }
  if (input.dayOfMonth !== undefined) {
    if (
      input.dayOfMonth !== null &&
      (!Number.isInteger(input.dayOfMonth) ||
        (input.dayOfMonth as number) < 1 ||
        (input.dayOfMonth as number) > 31)
    )
      throw new ManualRecurringError("Day must be 1–31");
    out.day_of_month = input.dayOfMonth as number | null;
  }
  if (input.startDate !== undefined || !partial) {
    if (!isISODate(input.startDate)) throw new ManualRecurringError("Invalid start date");
    out.start_date = input.startDate;
  }
  return out;
}

export function createManualRecurring(client: SqlClient, ws: number) {
  const items = async (tx: SqlClient): Promise<ManualItem[]> => {
    const rows = await tx.all<{
      id: number;
      name: string;
      account: string;
      currency: string;
      cadence: string;
      amount: string | null;
      dayOfMonth: string | null;
      startDate: string;
    }>(
      `SELECT id::int AS id, name, account, currency, cadence,
              amount::float8 AS amount, day_of_month AS "dayOfMonth",
              start_date::text AS "startDate"
         FROM manual_recurring
        WHERE workspace_id = $1 AND deleted_at IS NULL ORDER BY name`,
      [ws],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      account: row.account,
      currency: row.currency,
      cadence: row.cadence as Cadence,
      amount: row.amount == null ? null : Number(row.amount),
      dayOfMonth: row.dayOfMonth == null ? null : Number(row.dayOfMonth),
      startDate: row.startDate.slice(0, 10),
    }));
  };
  const attached = async (tx: SqlClient, id: number): Promise<AttachedTxn[]> => {
    const rows = await tx.all<{
      id: number;
      date: string;
      amount: string;
      description: string;
      account: string | null;
    }>(
      `SELECT t.id::int AS id, to_char(t.date, 'YYYY-MM-DD') AS date,
              t.charged_amount::float8 AS amount, t.description,
              t.account_number AS account
         FROM manual_recurring_txns m JOIN transactions t ON t.id = m.transaction_id
        WHERE m.series_id = $1 AND t.workspace_id = $2 AND NOT t.is_excluded
        ORDER BY t.date DESC`,
      [id, ws],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      date: row.date.slice(0, 10),
      amount: Number(row.amount),
      description: row.description,
      account: row.account,
    }));
  };
  const own = async (tx: SqlClient, id: unknown): Promise<number> => {
    if (!Number.isSafeInteger(id)) throw new ManualRecurringError("Invalid series");
    const r = await tx.get("SELECT 1 FROM manual_recurring WHERE workspace_id = $1 AND id = $2", [
      ws,
      id as number,
    ]);
    if (!r) throw new ManualRecurringError("Series not found");
    return id as number;
  };
  return {
    async list() {
      return inWorkspace(client, ws, async (tx) =>
        Promise.all(
          (await items(tx)).map(async (i) => {
            const txns = await attached(tx, i.id);
            return { ...i, transactions: txns, series: buildManualSeries(i, txns) };
          }),
        ),
      );
    },
    /** Series for the forecasts, plus the transaction ids they own so auto-detection doesn't count them again. */
    async forInsights(excludeAccounts: string[] = []) {
      return inWorkspace(client, ws, async (tx) => {
        const owned = new Set<number>();
        const series = (
          await Promise.all(
            (await items(tx)).map(async (i) => {
              const txns = await attached(tx, i.id);
              txns.forEach((t) => owned.add(t.id));
              // An account-less manual series can still contain a hidden account's charges.
              if (
                excludeAccounts.includes(i.account) ||
                txns.some((t) => t.account && excludeAccounts.includes(t.account))
              )
                return null;
              return buildManualSeries(i, txns);
            }),
          )
        ).filter((s): s is ReturnType<typeof buildManualSeries> => s != null);
        return { series, owned };
      });
    },
    /** Recent charges that could belong to a series: not attached yet, newest first, name match first. */
    async candidates(id: unknown) {
      return inWorkspace(client, ws, async (tx) => {
        const sid = await own(tx, id);
        const series = await tx.get<{ name: string; account: string }>(
          "SELECT name, account FROM manual_recurring WHERE id = $1",
          [sid],
        );
        if (!series) throw new ManualRecurringError("Series not found");
        const rows = await tx.all<{
          id: number;
          date: string;
          amount: string;
          description: string;
        }>(
          `SELECT id::int AS id, to_char(date, 'YYYY-MM-DD') AS date,
                  charged_amount::float8 AS amount, description
             FROM transactions
            WHERE workspace_id = $1 AND NOT is_excluded AND charged_amount < 0 AND date >= $2::date
              AND ($3 = '' OR account_number = $3)
              AND id NOT IN (SELECT transaction_id FROM manual_recurring_txns WHERE series_id = $4)
            ORDER BY (strpos(lower(description), lower($5)) = 0), date DESC LIMIT 30`,
          [ws, addDays(israelToday(), -400), series.account, sid, series.name],
        );
        return rows.map((row) => ({
          id: Number(row.id),
          date: row.date.slice(0, 10),
          amount: Number(row.amount),
          description: row.description,
        }));
      });
    },
    async create(input: Input) {
      const v = clean(input, false);
      return inWorkspace(client, ws, async (tx) => {
        const row = await tx.get<{ id: number }>(
          `INSERT INTO manual_recurring
             (workspace_id, name, account, cadence, amount, day_of_month, start_date)
           VALUES ($1, $2, $3, $4, $5, $6, $7::date)
           RETURNING id::int AS id`,
          [
            ws,
            v.name,
            v.account ?? "",
            v.cadence,
            v.amount ?? null,
            v.day_of_month ?? null,
            v.start_date,
          ],
        );
        return Number(row?.id ?? 0);
      });
    },
    async update(id: unknown, input: Input) {
      const v = clean(input, true);
      const keys = Object.keys(v);
      if (!keys.length) return;
      await inWorkspace(client, ws, async (tx) => {
        const sid = await own(tx, id);
        const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(", ");
        await tx.query(
          `UPDATE manual_recurring SET ${sets} WHERE workspace_id = $${keys.length + 1} AND id = $${keys.length + 2}`,
          [...keys.map((k) => v[k]), ws, sid],
        );
      });
    },
    /** Soft delete; restore = setDeleted(id, false). */
    async setDeleted(id: unknown, deleted: boolean) {
      await inWorkspace(client, ws, async (tx) => {
        const sid = await own(tx, id);
        await tx.query(
          `UPDATE manual_recurring
              SET deleted_at = CASE WHEN $1 THEN now() ELSE NULL END
            WHERE workspace_id = $2 AND id = $3`,
          [deleted, ws, sid],
        );
      });
    },
    async setAttached(id: unknown, transactionId: unknown, attach: boolean) {
      await inWorkspace(client, ws, async (tx) => {
        const sid = await own(tx, id);
        const txn =
          Number.isSafeInteger(transactionId) &&
          (await tx.get("SELECT 1 FROM transactions WHERE workspace_id = $1 AND id = $2", [
            ws,
            transactionId as number,
          ]));
        if (!txn) throw new ManualRecurringError("Transaction not found");
        if (attach)
          await tx.query(
            `INSERT INTO manual_recurring_txns (series_id, transaction_id)
             VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [sid, transactionId as number],
          );
        else
          await tx.query(
            "DELETE FROM manual_recurring_txns WHERE series_id = $1 AND transaction_id = $2",
            [sid, transactionId as number],
          );
      });
    },
  };
}
