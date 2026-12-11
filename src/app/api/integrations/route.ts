import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { listBankCredentials } from "@/server/db/queries/bank-credentials";
import { getCredentialStats } from "@/server/db/queries/sync-runs";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { accessEnabled } from "@/server/lib/user-access";
import { visibleCredentials } from "@/server/lib/credential-access";

export const GET = handle("integrations", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const creds = visibleCredentials(request, workspaceId, listBankCredentials(workspaceId));
  const ownerReview = accessEnabled();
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
      ownerProfileId: c.ownerProfileId,
      visibility: c.visibility,
      needsOwnerReview: ownerReview && c.ownerProfileId === null,
    };
  });
  return NextResponse.json(items);
});
