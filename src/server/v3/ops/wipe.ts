import type { SqlClient } from "@penny/db";
import { dumpPostgres } from "@/server/v3/pg-dump";

/** Pre-wipe backup hook, kept behind its own module so tests can replace pg_dump cleanly. */
export async function upsertOutboxEventForWipe(
  _client: SqlClient,
  _workspaceId: string,
): Promise<void> {
  dumpPostgres("before-wipe");
}
