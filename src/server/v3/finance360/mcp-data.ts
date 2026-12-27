import "server-only";

import { listConnections, listEnginePreferences, type SqlClient } from "@penny/db";

export async function listEnginePreferenceSummary(client: SqlClient, workspaceId: string) {
  const rows = await listEnginePreferences(client, workspaceId);
  return rows.map((row) => ({
    provider: row.provider,
    chosenEngine: row.chosenEngine,
    fallbackOrder: row.fallbackOrder,
    dryRunReference: row.dryRunReference,
  }));
}

export { listConnections };
