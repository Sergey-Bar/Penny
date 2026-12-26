import "server-only";
import type { SqlClient } from "@penny/db";
import {
  createCapturedCharge as createCapturedChargeRepo,
  createManualTransactionLegacy,
  deleteManualTransaction as deleteManualTransactionRepo,
  isDomainError,
  processPendingFileCleanup,
  updateTransactionFields as updateTransactionFieldsRepo,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { EditError } from "@/server/lib/edit-error";

/** Rows the user typed in (cash wallet or the add sheet). Everything else came from a bank/file and would return on the next sync. */
export const MANUAL_PROVIDERS = ["cash", "manual"];
export const isManualProvider = (provider: string) => MANUAL_PROVIDERS.includes(provider);

export type ManualInput = {
  kind?: unknown;
  amount?: unknown;
  date?: unknown;
  description?: unknown;
  categoryId?: unknown;
  account?: unknown;
  memo?: unknown;
  tags?: unknown;
  owner?: unknown;
  excluded?: unknown;
  businessSharePct?: unknown;
};

async function mapError<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isDomainError(error)) throw new EditError(error.message, error.status);
    throw error;
  }
}

export async function createManualTransaction(
  workspaceId: number,
  body: ManualInput,
  memberIds: string[],
  client: SqlClient = requireV3Database(),
): Promise<number> {
  return mapError(() =>
    createManualTransactionLegacy(
      client,
      String(workspaceId),
      body as Record<string, unknown>,
      memberIds,
    ),
  );
}

/** Manual rows: every field. Bank/file rows: only what the next sync will not overwrite (no amount, date, kind or account). */
export async function updateTransactionFields(
  workspaceId: number,
  id: number,
  body: ManualInput,
  memberIds: string[],
  client: SqlClient = requireV3Database(),
): Promise<void> {
  await mapError(() =>
    updateTransactionFieldsRepo(
      client,
      String(workspaceId),
      id,
      body as Record<string, unknown>,
      memberIds,
    ),
  );
}

/**
 * Moves a manual row to the trash and returns what is needed to re-create it. Bank rows cannot be
 * deleted: they would come back on the next sync. Receipt files follow the row out, so the trash
 * never keeps a link to a file that is already gone.
 */
export async function deleteManualTransaction(
  workspaceId: number,
  id: number,
  client: SqlClient = requireV3Database(),
): Promise<{
  kind: string;
  amount: number;
  date: string;
  description: string;
  categoryId: number | null;
  account: string;
  memo: string | null;
  owner: string | null;
  excluded: boolean;
  businessSharePct: number;
  tags: string[];
}> {
  const deleted = await mapError(() =>
    deleteManualTransactionRepo(client, String(workspaceId), id),
  );
  await processPendingFileCleanup(client, String(workspaceId)).catch(() => {});
  return deleted;
}

/** Saves a texted card charge on the card it names (cash wallet when the card is unknown) as a pending manual expense. */
export async function createCapturedCharge(
  workspaceId: number,
  c: { amount: number; description: string; date: string; last4?: string },
  client: SqlClient = requireV3Database(),
): Promise<number> {
  return mapError(() => createCapturedChargeRepo(client, String(workspaceId), c));
}
