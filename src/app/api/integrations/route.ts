import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { listBankCredentials } from "@/server/db/queries/bank-credentials";
import { getCredentialStats } from "@/server/db/queries/sync-runs";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

export const GET = handle("integrations", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const creds = listBankCredentials(workspaceId);
  const items = creds.map((c) => {
    const stats = getCredentialStats(workspaceId, c.id, c.provider);
    return {
      id: c.id,
      provider: c.provider,
      label: c.label,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      lastSyncAt: stats.lastSyncAt,
      transactionCount: stats.transactionCount,
      requiresManualTwoFactor: c.requiresManualTwoFactor,
      hasTwoFactorToken: c.hasTwoFactorToken,
      consentedAt: c.consentedAt,
      consentedBy: c.consentedBy,
    };
  });
  return NextResponse.json(items);
});
