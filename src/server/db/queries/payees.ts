import "server-only";

import {
  addPayeeAlias as addPayeeAliasInDb,
  assignPayee as assignPayeeInDb,
  backfillPayees as backfillPayeesInDb,
  createPayee as createPayeeInDb,
  listPayees as listPayeesInDb,
  mergePayees as mergePayeesInDb,
  payeeReport as payeeReportInDb,
  previewPayeeMerge as previewPayeeMergeInDb,
  PayeeError,
  type Payee,
  type PayeeMergePreview,
  type PayeeReportRow,
  type SqlClient,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

export type { Payee, PayeeMergePreview, PayeeReportRow };

/** A payee is the person or business behind a merchant key; the key stays the learning layer. */
export async function listPayees(
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<Payee[]> {
  return listPayeesInDb(client, String(workspaceId));
}

export async function createPayee(
  workspaceId: number,
  name: string,
  options: { defaultCategoryId?: number | null; defaultKind?: Payee["defaultKind"] } = {},
  client: SqlClient = requireV3Database(),
): Promise<Payee> {
  try {
    return await createPayeeInDb(client, String(workspaceId), name, options);
  } catch (error) {
    if (error instanceof PayeeError && error.code === "invalid")
      throw new Error("payee name is required");
    throw error;
  }
}

export async function addPayeeAlias(
  workspaceId: number,
  payeeId: number,
  rawPattern: string,
  sourceKey?: string | null,
  client: SqlClient = requireV3Database(),
): Promise<boolean> {
  const pattern = rawPattern.trim();
  if (!pattern) return false;
  try {
    return await addPayeeAliasInDb(client, String(workspaceId), payeeId, pattern, sourceKey);
  } catch (error) {
    if (error instanceof PayeeError && error.code === "not-found") return false;
    throw error;
  }
}

export async function assignPayee(
  workspaceId: number,
  transactionId: number,
  payeeId: number | null,
  client: SqlClient = requireV3Database(),
): Promise<boolean> {
  return assignPayeeInDb(client, String(workspaceId), transactionId, payeeId);
}

export async function previewPayeeMerge(
  workspaceId: number,
  sourceId: number,
  targetId: number,
  client: SqlClient = requireV3Database(),
): Promise<PayeeMergePreview | null> {
  if (sourceId === targetId) return null;
  return previewPayeeMergeInDb(client, String(workspaceId), sourceId, targetId);
}

/**
 * Merge source into target: aliases and transactions move, the history stays untouched. Returns
 * the moved alias/transaction counts so the caller can show what changed.
 */
export async function mergePayees(
  workspaceId: number,
  sourceId: number,
  targetId: number,
  client: SqlClient = requireV3Database(),
): Promise<{ aliases: number; transactions: number } | null> {
  if (sourceId === targetId) return null;
  return mergePayeesInDb(client, String(workspaceId), sourceId, targetId);
}

/**
 * Lazy backfill: one payee per distinct merchant key, assigned only to rows that still have none.
 * New keys continue to arrive without a payee until this runs again, by design.
 */
export async function backfillPayees(
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<{ created: number; assigned: number }> {
  return backfillPayeesInDb(client, String(workspaceId));
}

export async function payeeReport(
  workspaceId: number,
  from: string,
  to: string,
  client: SqlClient = requireV3Database(),
): Promise<PayeeReportRow[]> {
  return payeeReportInDb(client, String(workspaceId), from, to);
}
