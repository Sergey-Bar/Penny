import "server-only";

import { forgetImportMerchant, type SqlClient } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

/**
 * Correct a merchant memory: delete the learned category and clear automatic categories on the
 * given rows. A category the forget did not clear is marked as the person's choice so a later
 * local categorization pass cannot overwrite it.
 */
export async function forgetMerchant(
  workspaceId: number,
  merchant: string,
  transactionIds: readonly number[] = [],
  client: SqlClient = requireV3Database(),
): Promise<{ forgotten: number; cleared: number }> {
  return forgetImportMerchant(client, String(workspaceId), merchant, transactionIds);
}
