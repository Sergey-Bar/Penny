import "server-only";

import type { SqlClient } from "@penny/db";
import { addDays, daysBetween } from "../lib/date-utils";
import { isBankProvider } from "../lib/transfers";
import { normalizeMerchant } from "../rules/normalize";
import type { FlowSnapshot } from "@/lib/flow-matches";
import type { FlowType } from "@/lib/flows";
import { reconcileFlowsSqlite } from "./pairing-sqlite";

/**
 * Finds the rows that only make sense together: the two halves of a transfer between our own
 * accounts, a refund and the purchase it reverses, and a loan repayment and the loan it pays.
 * Linking them keeps a transfer out of income and spending and puts a refund back on the category
 * it came from. Every link is recorded with the state it replaced, so the user can undo it.
 */

const REFUND_WINDOW_DAYS = 60;
const TRANSFER_WINDOW_DAYS = 3;
// Transfers move the same amount twice. A few agorot of rounding is normal, a percent is not.
const amountTolerance = (amount: number) => Math.max(0.05, Math.abs(amount) * 0.005);
const LOAN_TEXT = /הלוואה|הלוואת|\bloan\b/i;
// Salary, rent, pension and benefits are one-sided movements that can share an amount with a real
// transfer. They are never evidence of a transfer between our own accounts.
const SALARY_RENT_TEXT =
  /משכורת|שכר\s*עבודה|שכר\s*חודש|שכר\s*דירה|שכירות|rent|salary|payroll|wage|קצבת\s*פנסיה|קצבת\s*זקנה|קצבת\s*ילדים|pension|allowance/i;
// Words that describe moving money rather than buying something. At least one side needs one.
const TRANSFER_TEXT =
  /העבר[הת]?|בין\s*חשבונות|מעבר\s*כספים|transfer|internal\s*transfer|הפקדה|משיכה|bit\b|paybox/i;

interface Row {
  id: number;
  account: string;
  provider: string;
  date: string;
  amount: number;
  kind: string;
  description: string;
  flowType: FlowType;
  categoryId: number | null;
  linkedTxnId: number | null;
  transferPairId: number | null;
}

export interface FlowReconcileResult {
  /** Pairs of rows linked as one transfer. */
  transfersPaired: number;
  refundsLinked: number;
  loansLinked: number;
}

/** Same merchant, or one description inside the other ("זיכוי זארה" vs "זארה"). */
function merchantScore(a: string, b: string): number {
  const left = normalizeMerchant(a);
  const right = normalizeMerchant(b);
  if (!left || !right) return 0;
  if (left === right) return 2;
  if (left.includes(right) || right.includes(left)) return 1;
  return 0;
}

const SELECT_ROWS = `SELECT id::int AS id, account_number AS account, provider, date, charged_amount::float8 AS amount, kind,
        description, flow_type AS "flowType", category_id::int AS "categoryId",
        linked_txn_id::int AS "linkedTxnId", transfer_pair_id::int AS "transferPairId"
  FROM transactions
  WHERE workspace_id = $1 AND status = 'completed' AND charged_amount <> 0 AND pairing_locked = false
  ORDER BY date, id`;

function snapshot(row: Row): FlowSnapshot {
  return {
    id: row.id,
    kind: row.kind,
    flow_type: row.flowType,
    linked_txn_id: row.linkedTxnId,
    transfer_pair_id: row.transferPairId,
    category_id: row.categoryId,
  };
}

/**
 * Runs the three passes in one transaction. Safe to call after every sync: only unlinked,
 * unlocked rows are considered, so it pairs what is new and leaves earlier decisions alone.
 * The numeric signature remains the legacy SQLite path until the sync pipeline is ported.
 */
export function reconcileFlows(workspaceId: number): FlowReconcileResult;
export function reconcileFlows(
  client: SqlClient,
  workspaceId: number,
): Promise<FlowReconcileResult>;
export function reconcileFlows(
  first: SqlClient | number,
  maybeWorkspaceId?: number,
): FlowReconcileResult | Promise<FlowReconcileResult> {
  if (typeof first === "number") return reconcileFlowsSqlite(first);
  return reconcileFlowsPg(first, maybeWorkspaceId ?? 1);
}

async function reconcileFlowsPg(
  client: SqlClient,
  workspaceId: number,
): Promise<FlowReconcileResult> {
  return client.transaction(async (tx): Promise<FlowReconcileResult> => {
    const rows = await tx.all<Row>(SELECT_ROWS, [workspaceId]);
    const result: FlowReconcileResult = { transfersPaired: 0, refundsLinked: 0, loansLinked: 0 };

    const setFlow = (
      flowType: string,
      linkedTxnId: number | null,
      id: number,
    ): Promise<unknown> =>
      tx.query(
        `UPDATE transactions SET flow_type = $1, linked_txn_id = $2, updated_at = now()
         WHERE id = $3 AND workspace_id = $4`,
        [flowType, linkedTxnId, id, workspaceId],
      );
    const linkTransfer = (pairId: number, id: number): Promise<unknown> =>
      tx.query(
        `UPDATE transactions SET flow_type = 'transfer_internal', kind = 'transfer',
           transfer_pair_id = $1, updated_at = now()
         WHERE id = $2 AND workspace_id = $3`,
        [pairId, id, workspaceId],
      );
    const linkRefund = (
      otherTxnId: number,
      categoryId: number | null,
      id: number,
    ): Promise<unknown> =>
      tx.query(
        `UPDATE transactions SET linked_txn_id = $1, category_id = COALESCE(category_id, $2),
           updated_at = now()
         WHERE id = $3 AND workspace_id = $4`,
        [otherTxnId, categoryId, id, workspaceId],
      );
    const recordMatch = (
      kind: string,
      primaryTxnId: number,
      otherTxnId: number | null,
      beforeJson: string,
    ): Promise<unknown> =>
      tx.query(
        `INSERT INTO flow_matches (workspace_id, kind, primary_txn_id, other_txn_id, before_json)
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [workspaceId, kind, primaryTxnId, otherTxnId, beforeJson],
      );

    // 1. Loans first: a drawdown is not income, and a repayment is not a subscription.
    // detectKind already files a loan deposit as a transfer, so accept both transfer_internal and income here.
    const drawdowns = rows.filter(
      (r) =>
        r.amount > 0 &&
        isBankProvider(r.provider) &&
        LOAN_TEXT.test(r.description) &&
        r.flowType !== "refund" &&
        r.flowType !== "loan_drawdown",
    );
    for (const drawdown of drawdowns) {
      const before = snapshot(drawdown);
      await tx.query(
        `UPDATE transactions SET flow_type = 'loan_drawdown', kind = 'transfer', updated_at = now()
         WHERE id = $1 AND workspace_id = $2`,
        [drawdown.id, workspaceId],
      );
      drawdown.flowType = "loan_drawdown";
      drawdown.kind = "transfer";
      await recordMatch("loan_drawdown", drawdown.id, null, JSON.stringify([before]));
    }
    // A drawdown may have been labelled in an earlier pass (another sync), so look at every
    // drawdown in this workspace's rows, not only the ones detected in this pass.
    const drawdownPool = rows.filter((r) => r.amount > 0 && r.flowType === "loan_drawdown");
    const repayments = rows.filter(
      (r) =>
        r.amount < 0 &&
        isBankProvider(r.provider) &&
        LOAN_TEXT.test(r.description) &&
        r.flowType === "expense",
    );
    for (const repayment of repayments) {
      const loan = [...drawdownPool].reverse().find((d) => d.date <= repayment.date) ?? null;
      const before = snapshot(repayment);
      await setFlow("loan_repayment", loan?.id ?? null, repayment.id);
      repayment.flowType = "loan_repayment";
      repayment.linkedTxnId = loan?.id ?? null;
      await recordMatch(
        "loan_repayment",
        repayment.id,
        loan?.id ?? null,
        JSON.stringify([before]),
      );
      if (loan) result.loansLinked++;
    }

    // 2. Transfers between our own bank accounts: opposite amounts, different accounts, close dates.
    // Amount and date alone are not enough (a salary and a rent payment can match); require
    // transfer wording or the same merchant, and never pair a salary/rent-like row.
    const negatives = rows.filter(
      (r) =>
        r.amount < 0 &&
        r.flowType === "expense" &&
        isBankProvider(r.provider) &&
        r.transferPairId == null,
    );
    const positives = rows.filter(
      (r) =>
        r.amount > 0 &&
        isBankProvider(r.provider) &&
        (r.flowType === "income" || r.flowType === "transfer_internal") &&
        r.transferPairId == null,
    );
    const used = new Set<number>();
    const markReview = (id: number): Promise<unknown> =>
      tx.query(
        `UPDATE transactions SET needs_review = true, updated_at = now()
         WHERE id = $1 AND workspace_id = $2`,
        [id, workspaceId],
      );
    for (const positive of positives) {
      if (SALARY_RENT_TEXT.test(positive.description)) continue;
      const tolerance = amountTolerance(positive.amount);
      const nearby = negatives.filter(
        (n) =>
          !used.has(n.id) &&
          !SALARY_RENT_TEXT.test(n.description) &&
          n.account !== positive.account &&
          Math.abs(Math.abs(n.amount) - positive.amount) <= tolerance &&
          Math.abs(daysBetween(n.date, positive.date)) <= TRANSFER_WINDOW_DAYS,
      );
      if (nearby.length === 0) continue;
      const positiveTransfer = TRANSFER_TEXT.test(positive.description);
      const ranked = nearby
        .map((row) => {
          const merchant = merchantScore(row.description, positive.description);
          const transfer = positiveTransfer || TRANSFER_TEXT.test(row.description);
          const gap = Math.abs(daysBetween(row.date, positive.date));
          const evidence = merchant > 0 && transfer ? 3 : transfer ? 2 : merchant > 0 ? 1 : 0;
          return { row, merchant, transfer, gap, evidence };
        })
        // A merchant match on the same/next day is enough; an explicit transfer word buys the
        // full three-day window. No wording and no merchant match is not a transfer.
        .filter((r) => r.evidence > 0 && (r.transfer || r.gap <= 1))
        .sort((a, b) => b.evidence - a.evidence || a.gap - b.gap)[0];
      if (!ranked) {
        // The amounts and dates line up but nothing says these are the same movement. Keep both
        // rows visible for a person instead of silently removing a real expense from spending.
        await markReview(nearby[0].id);
        await markReview(positive.id);
        continue;
      }
      const candidate = ranked.row;
      const before = [snapshot(candidate), snapshot(positive)];
      used.add(candidate.id);
      await linkTransfer(candidate.id, candidate.id);
      await linkTransfer(candidate.id, positive.id);
      candidate.flowType = "transfer_internal";
      candidate.kind = "transfer";
      candidate.transferPairId = candidate.id;
      positive.flowType = "transfer_internal";
      positive.kind = "transfer";
      positive.transferPairId = candidate.id;
      await recordMatch("transfer", candidate.id, positive.id, JSON.stringify(before));
      result.transfersPaired++;
    }

    // 3. Refunds: same account, same amount, up to two months after the purchase.
    const alreadyLinked = new Set(
      (
        await tx.all<{ id: number }>(
          `SELECT linked_txn_id::int AS id FROM transactions
           WHERE workspace_id = $1 AND linked_txn_id IS NOT NULL`,
          [workspaceId],
        )
      ).map((r) => r.id),
    );
    const purchases = rows.filter((r) => r.amount < 0 && r.flowType === "expense");
    // A refund that is already linked is done; re-recording it would collide with its own match.
    const refunds = rows.filter(
      (r) => r.amount > 0 && r.flowType === "refund" && r.linkedTxnId === null,
    );
    for (const refund of refunds) {
      const pool = purchases.filter(
        (p) =>
          !alreadyLinked.has(p.id) &&
          p.account === refund.account &&
          p.date <= refund.date &&
          refund.date <= addDays(p.date, REFUND_WINDOW_DAYS) &&
          Math.abs(Math.abs(p.amount) - refund.amount) <= amountTolerance(refund.amount),
      );
      if (pool.length === 0) continue;
      const best = pool
        .map((p) => ({ row: p, score: merchantScore(p.description, refund.description) }))
        .sort(
          (a, b) =>
            b.score - a.score ||
            Math.abs(daysBetween(a.row.date, refund.date)) -
              Math.abs(daysBetween(b.row.date, refund.date)),
        )[0];
      // A lone exact match on the same account is safe; otherwise require the merchant to match.
      if (best.score === 0 && pool.length > 1) continue;
      const splitRow = await tx.get<{ id: number | null }>(
        `SELECT category_id::int AS id FROM transaction_allocations
         WHERE transaction_id = $1 ORDER BY amount_cents DESC LIMIT 1`,
        [best.row.id],
      );
      const splitCategory = splitRow?.id ?? null;
      const before = snapshot(refund);
      await linkRefund(best.row.id, splitCategory ?? best.row.categoryId, refund.id);
      alreadyLinked.add(best.row.id);
      refund.linkedTxnId = best.row.id;
      refund.categoryId = refund.categoryId ?? splitCategory ?? best.row.categoryId;
      await recordMatch("refund", refund.id, best.row.id, JSON.stringify([before]));
      result.refundsLinked++;
    }

    return result;
  });
}

/** Exported for the tests and for callers that already hold a row. */
export { merchantScore, amountTolerance };
