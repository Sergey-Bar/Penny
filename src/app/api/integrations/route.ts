import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { listBankCredentials } from "@/server/db/queries/bank-credentials";
import { getCredentialStats } from "@/server/db/queries/sync-runs";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requestAccessEnabled } from "@/server/lib/auth-headers";
import { visibleCredentials } from "@/server/lib/credential-access";

export const GET = handle("integrations", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const creds = await visibleCredentials(request, workspaceId, listBankCredentials(workspaceId));
  const ownerReview = requestAccessEnabled(request);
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
