import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { listAccounts } from "@/server/db/queries/accounts";
import {
  listAccountShares,
  setAccountShare,
  type AccountVisibility,
} from "@/server/db/queries/account-shares";
import { writeAudit } from "@/server/audit/audit";
import { safePositiveInt } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

const VISIBILITIES: AccountVisibility[] = ["private", "totals", "shared"];

/** GET /api/household/shares — accounts and their sharing choice, for the household screen. */
export const GET = handle("household/shares", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const shares = new Map(listAccountShares(workspaceId).map((share) => [share.accountId, share]));
  return NextResponse.json({
    accounts: listAccounts(workspaceId).map((account) => ({
      id: account.id,
      label: account.label,
      kind: account.kind,
      currency: account.currency,
      visibility: shares.get(account.id)?.visibility ?? "shared",
      ownerMemberId: shares.get(account.id)?.ownerMemberId ?? null,
    })),
  });
});

interface PutBody {
  accountId?: unknown;
  visibility?: unknown;
  ownerMemberId?: unknown;
}

/** PUT /api/household/shares — set one account's visibility; every change is audited. */
export const PUT = handle("household/shares", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as PutBody | null;
  const accountId = safePositiveInt(body?.accountId);
  const visibility = body?.visibility;
  if (accountId == null)
    return NextResponse.json({ error: "accountId is required" }, { status: 400 });
  if (!VISIBILITIES.includes(visibility as AccountVisibility))
    return NextResponse.json({ error: "invalid visibility" }, { status: 400 });
  const account = listAccounts(workspaceId, { includeArchived: true }).find(
    (row) => row.id === accountId,
  );
  if (!account) return NextResponse.json({ error: "account not found" }, { status: 404 });
  const previous = listAccountShares(workspaceId).find((share) => share.accountId === accountId);
  const ownerMemberId =
    typeof body?.ownerMemberId === "string" && body.ownerMemberId.trim()
      ? body.ownerMemberId.trim().slice(0, 80)
      : (previous?.ownerMemberId ?? null);
  const share = setAccountShare(
    workspaceId,
    accountId,
    visibility as AccountVisibility,
    ownerMemberId,
  );
  writeAudit({
    workspaceId,
    actor: "user",
    action: "household.account_share",
    entityType: "account_shares",
    entityId: accountId,
    before: previous
      ? { visibility: previous.visibility, ownerMemberId: previous.ownerMemberId }
      : null,
    after: { visibility: share.visibility, ownerMemberId: share.ownerMemberId },
  });
  return NextResponse.json({ share });
});
