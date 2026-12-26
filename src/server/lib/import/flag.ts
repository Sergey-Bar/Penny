import "server-only";

import { getWorkspaceSetting, setWorkspaceSetting, type SqlClient } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

/** `import_v2` per workspace, with an env override for CI/demo (`PENNY_IMPORT_V2=1`). */
export async function importV2Enabled(
  workspaceId: number,
  client: SqlClient = requireV3Database(),
): Promise<boolean> {
  if (process.env.PENNY_IMPORT_V2 === "1") return true;
  return (await getWorkspaceSetting(client, String(workspaceId), "import_v2")) === "true";
}

export async function setImportV2(
  workspaceId: number,
  enabled: boolean,
  client: SqlClient = requireV3Database(),
): Promise<void> {
  await setWorkspaceSetting(client, String(workspaceId), "import_v2", enabled ? "true" : "false");
}
