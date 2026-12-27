import "server-only";

import type { SqlClient } from "@penny/db";
import type { Playbook } from "@penny/core/finance360";
import { listMembersWithFacts } from "./service";

export async function computePlaybooksForWorkspace(
  client: SqlClient,
  workspaceId: string,
  memberId?: number,
): Promise<{ memberId: number; memberName: string; playbooks: Playbook[] }[]> {
  const rows = await listMembersWithFacts(client, workspaceId, { memberId, viewerRole: "self" });
  return rows.map((row) => ({
    memberId: row.member.id,
    memberName: row.member.name,
    playbooks: row.playbooks,
  }));
}
