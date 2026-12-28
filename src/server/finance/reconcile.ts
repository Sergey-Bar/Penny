import "server-only";

import { inWorkspace, type SqlClient } from "@penny/db";
import { randomUUID } from "node:crypto";
import { addDays, daysBetween, israelToday } from "../lib/date-utils";
import { amountTolerance, merchantScore } from "./pairing";

export interface DupRow {
  id: number;
  account: string;
  currency: string;
  amount: number;
  date: string;
  status: "pending" | "completed";
  provider: string;
  syncRunId: number;
  description: string;
}
export interface DupPair {
  a: DupRow;
  b: DupRow;
  /** The row to keep by default: the booked one, else the bank's over a file import, else the older. */
  keepId: number;
}

const WINDOW_DAYS = 3;
// A pending charge often books at a slightly different amount (tip, FX); anything else must match to the agora.
const PENDING_DRIFT = 0.15;

export const pairKey = (x: number, y: number) => (x < y ? `${x}-${y}` : `${y}-${x}`);

function keeper(a: DupRow, b: DupRow): number {
  if (a.status !== b.status) return a.status === "completed" ? a.id : b.id;
  if ((a.provider === "file") !== (b.provider === "file"))
    return a.provider === "file" ? b.id : a.id;
  return Math.min(a.id, b.id);
}

/**
 * Likely duplicate pairs: same account and currency, same sign, dates within 3 days, amounts equal (or close when one
 * is still pending), and from different syncs or states, so two coffees bought in one sync never pair. Each row joins
 * one pair at most, the closest first.
 */
export function findDuplicatePairs(rows: DupRow[], dismissed: Set<string>): DupPair[] {
  const candidates: { a: DupRow; b: DupRow; score: number }[] = [];
  const byAccount = new Map<string, DupRow[]>();
  for (const r of rows) {
    const k = `${r.account}|${r.currency}`;
    byAccount.set(k, [...(byAccount.get(k) ?? []), r]);
  }
  for (const list of byAccount.values()) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const [a, b] = [list[i], list[j]];
        if (Math.sign(a.amount) !== Math.sign(b.amount)) continue;
        if (a.status === b.status && a.syncRunId === b.syncRunId && a.provider === b.provider)
          continue;
        if (dismissed.has(pairKey(a.id, b.id))) continue;
        const gap = Math.abs(daysBetween(a.date, b.date));
        if (gap > WINDOW_DAYS) continue;
        const diff = Math.abs(a.amount - b.amount);
        const exact = diff <= amountTolerance(a.amount);
        const drift = a.status !== b.status && diff <= Math.abs(a.amount) * PENDING_DRIFT;
        const names = merchantScore(a.description, b.description);
        // A near (not exact) amount needs the same merchant to count.
        if (!exact && !(drift && names > 0)) continue;
        candidates.push({ a, b, score: (exact ? 4 : 0) + names * 2 - gap });
      }
  }
  candidates.sort((x, y) => y.score - x.score);
  const used = new Set<number>();
  const out: DupPair[] = [];
  for (const c of candidates) {
    if (used.has(c.a.id) || used.has(c.b.id)) continue;
    used.add(c.a.id).add(c.b.id);
    out.push({ a: c.a, b: c.b, keepId: keeper(c.a, c.b) });
  }
  return out;
}

export class ReconcileError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

type Snap = {
  id: number;
  category_id: number | null;
  category_source: string | null;
  owner: string | null;
  is_excluded: boolean;
  needs_review: boolean;
  tags: string[];
  parts: { position: number; category_id: number | null; amount_cents: number }[];
  links: number[];
};
type Undo = { rows: Snap[]; dismissed: [number, number][] };

export function createReconcile(client: SqlClient, ws: number) {
  type Tx = SqlClient;

  const snap = async (tx: Tx, id: number): Promise<Snap> => {
    const r = await tx.get<{
      id: number;
      category_id: number | null;
      category_source: string | null;
      owner: string | null;
      is_excluded: boolean;
      needs_review: boolean;
    }>(
      `SELECT id::int AS id, category_id::int AS category_id, category_source, owner,
              is_excluded, needs_review
         FROM transactions WHERE workspace_id = $1 AND id = $2`,
      [ws, id],
    );
    if (!r) throw new ReconcileError("Transaction not found", 404);
    const tags = await tx.all<{ tag: string }>(
      "SELECT tag FROM transaction_tags WHERE transaction_id = $1 ORDER BY tag",
      [id],
    );
    const parts = await tx.all<{
      position: number;
      category_id: number | null;
      amount_cents: number;
    }>(
      `SELECT position, category_id::int AS category_id, amount_cents
         FROM transaction_allocations WHERE transaction_id = $1 ORDER BY position`,
      [id],
    );
    const links = await tx.all<{ series_id: number }>(
      "SELECT series_id::int AS series_id FROM manual_recurring_txns WHERE transaction_id = $1",
      [id],
    );
    return {
      ...r,
      tags: tags.map((t) => t.tag),
      parts: parts.map((p) => ({
        position: Number(p.position),
        category_id: p.category_id == null ? null : Number(p.category_id),
        amount_cents: Number(p.amount_cents),
      })),
      links: links.map((l) => Number(l.series_id)),
    };
  };

  const restore = async (tx: Tx, s: Snap): Promise<void> => {
    await tx.query(
      `UPDATE transactions
          SET category_id = $1, category_source = $2, owner = $3,
              is_excluded = $4, needs_review = $5, updated_at = now()
        WHERE workspace_id = $6 AND id = $7`,
      [
        s.category_id,
        s.category_source,
        s.owner,
        Boolean(s.is_excluded),
        Boolean(s.needs_review),
        ws,
        s.id,
      ],
    );
    await tx.query("DELETE FROM transaction_tags WHERE transaction_id = $1", [s.id]);
    for (const tag of s.tags)
      await tx.query(
        "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES ($1, $2, $3)",
        [ws, s.id, tag],
      );
    await tx.query("DELETE FROM transaction_allocations WHERE transaction_id = $1", [s.id]);
    for (const p of s.parts)
      await tx.query(
        `INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents)
         VALUES ($1, $2, $3, $4)`,
        [s.id, p.position, p.category_id, p.amount_cents],
      );
    await tx.query("DELETE FROM manual_recurring_txns WHERE transaction_id = $1", [s.id]);
    for (const sid of s.links)
      await tx.query(
        "INSERT INTO manual_recurring_txns (series_id, transaction_id) VALUES ($1, $2)",
        [sid, s.id],
      );
  };

  const record = async (tx: Tx, u: Undo): Promise<{ undoToken: string }> => {
    const token = randomUUID();
    await tx.query(
      "INSERT INTO reconcile_undo (token, workspace_id, before_json) VALUES ($1, $2, $3::jsonb)",
      [token, ws, JSON.stringify(u)],
    );
    await tx.query("DELETE FROM reconcile_undo WHERE created_at < now() - interval '1 day'");
    return { undoToken: token };
  };

  const hide = (tx: Tx, id: number): Promise<unknown> =>
    tx.query(
      "UPDATE transactions SET is_excluded = true, updated_at = now() WHERE workspace_id = $1 AND id = $2",
      [ws, id],
    );

  const dismissedSet = async (tx: Tx): Promise<Set<string>> => {
    const rows = await tx.all<{ txn_a: number; txn_b: number }>(
      "SELECT txn_a, txn_b FROM reconcile_dismissed WHERE workspace_id = $1",
      [ws],
    );
    return new Set(rows.map((d) => pairKey(d.txn_a, d.txn_b)));
  };

  return {
    async pairs(): Promise<DupPair[]> {
      return inWorkspace(client, ws, async (tx) => {
        const rows = (
          await tx.all<Record<string, unknown>>(
            `SELECT id::int AS id, account_number AS account,
                    COALESCE(charged_currency, original_currency) AS currency,
                    charged_amount::float8 AS amount, date::text AS date, status, provider,
                    sync_run_id::int AS "syncRunId", description
               FROM transactions
              WHERE workspace_id = $1 AND NOT is_excluded AND date >= $2::date
              ORDER BY date`,
            [ws, addDays(israelToday(), -180)],
          )
        ).map((row) => ({
          id: Number(row.id),
          account: String(row.account),
          currency: String(row.currency),
          amount: Number(row.amount),
          date: String(row.date).slice(0, 10),
          status: row.status as DupRow["status"],
          provider: String(row.provider),
          syncRunId: Number(row.syncRunId),
          description: String(row.description),
        }));
        return findDuplicatePairs(rows, await dismissedSet(tx));
      });
    },
    async stale(
      days: number,
      today: string,
    ): Promise<
      { id: number; description: string; amount: number; date: string; account: string }[]
    > {
      return inWorkspace(client, ws, async (tx) => {
        const rows = await tx.all<{
          id: number;
          description: string;
          amount: string;
          date: string;
          account: string;
        }>(
          `SELECT id::int AS id, description, charged_amount::text AS amount,
                  date::text AS date, account_number AS account
             FROM transactions
            WHERE workspace_id = $1 AND status = 'pending' AND NOT is_excluded
              AND date < $2::date
            ORDER BY date`,
          [ws, addDays(today, -days)],
        );
        return rows.map((row) => ({
          id: Number(row.id),
          description: row.description,
          amount: Number(row.amount),
          date: String(row.date).slice(0, 10),
          account: row.account,
        }));
      });
    },
    /** Keeps one row, carries the other's category, tags, owner, split and recurring links over, and hides the other. */
    async merge(keepId: number, dropId: number): Promise<{ undoToken: string }> {
      if (keepId === dropId) throw new ReconcileError("Choose two different transactions");
      return inWorkspace(client, ws, async (tx) => {
        const keep = await snap(tx, keepId);
        const drop = await snap(tx, dropId);
        if (!keep.category_id && drop.category_id)
          await tx.query(
            `UPDATE transactions
                SET category_id = $1, category_source = $2, needs_review = $3
              WHERE workspace_id = $4 AND id = $5`,
            [drop.category_id, drop.category_source, Boolean(drop.needs_review), ws, keepId],
          );
        if (!keep.owner && drop.owner)
          await tx.query("UPDATE transactions SET owner = $1 WHERE workspace_id = $2 AND id = $3", [
            drop.owner,
            ws,
            keepId,
          ]);
        for (const tag of drop.tags)
          await tx.query(
            `INSERT INTO transaction_tags (workspace_id, transaction_id, tag)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [ws, keepId, tag],
          );
        const amountRow = await tx.get<{ a: number }>(
          "SELECT charged_amount::float8 AS a FROM transactions WHERE workspace_id = $1 AND id = $2",
          [ws, keepId],
        );
        const keepCents = Math.round(Math.abs(amountRow?.a ?? 0) * 100);
        // A split only carries over when its parts still add up to the kept row's amount.
        if (
          !keep.parts.length &&
          drop.parts.length &&
          drop.parts.reduce((s, p) => s + p.amount_cents, 0) === keepCents
        )
          for (const p of drop.parts)
            await tx.query(
              `INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents)
               VALUES ($1, $2, $3, $4)`,
              [keepId, p.position, p.category_id, p.amount_cents],
            );
        for (const sid of drop.links)
          await tx.query(
            `INSERT INTO manual_recurring_txns (series_id, transaction_id)
             VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [sid, keepId],
          );
        await hide(tx, dropId);
        return record(tx, { rows: [keep, drop], dismissed: [] });
      });
    },
    async dismiss(x: number, y: number): Promise<{ undoToken: string }> {
      if (x === y) throw new ReconcileError("Choose two different transactions");
      return inWorkspace(client, ws, async (tx) => {
        await snap(tx, x);
        await snap(tx, y);
        const [a, b] = x < y ? [x, y] : [y, x];
        await tx.query(
          `INSERT INTO reconcile_dismissed (workspace_id, txn_a, txn_b)
           VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [ws, a, b],
        );
        return record(tx, { rows: [], dismissed: [[a, b]] });
      });
    },
    /** Hides rows (a bad row, or pending rows that never settled). Undo shows them again. */
    async remove(ids: number[]): Promise<{ undoToken: string }> {
      if (!ids.length || ids.length > 500) throw new ReconcileError("Choose 1–500 transactions");
      return inWorkspace(client, ws, async (tx) => {
        const rows: Snap[] = [];
        for (const id of ids) rows.push(await snap(tx, id));
        for (const id of ids) await hide(tx, id);
        return record(tx, { rows, dismissed: [] });
      });
    },
    async undo(token: string): Promise<{ undoToken: null }> {
      return inWorkspace(client, ws, async (tx) => {
        const h = await tx.get<{ before_json: string | Undo }>(
          `SELECT before_json FROM reconcile_undo
            WHERE token = $1 AND workspace_id = $2 AND created_at >= now() - interval '1 day'`,
          [token, ws],
        );
        if (!h) throw new ReconcileError("Undo expired or already used", 409);
        const u =
          typeof h.before_json === "string" ? (JSON.parse(h.before_json) as Undo) : h.before_json;
        for (const row of u.rows) await restore(tx, row);
        for (const [a, b] of u.dismissed)
          await tx.query(
            "DELETE FROM reconcile_dismissed WHERE workspace_id = $1 AND txn_a = $2 AND txn_b = $3",
            [ws, a, b],
          );
        await tx.query("DELETE FROM reconcile_undo WHERE token = $1", [token]);
        return { undoToken: null };
      });
    },
  };
}
