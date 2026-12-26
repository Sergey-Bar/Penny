import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import {
  accountExists,
  getHouseholdShares,
  listAccountShares,
  setAccountShare,
  type AccountVisibility,
} from "@/server/db/queries/account-shares";
import { safePositiveInt } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

const VISIBILITIES: AccountVisibility[] = ["private", "totals", "shared"];

/** GET /api/household/shares — accounts and their sharing choice, for the household screen. */
export const GET = handle("household/shares", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json(await getHouseholdShares(workspaceId));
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
  if (!(await accountExists(workspaceId, accountId)))
    return NextResponse.json({ error: "account not found" }, { status: 404 });
  const previous = (await listAccountShares(workspaceId)).find(
    (share) => share.accountId === accountId,
  );
  const ownerMemberId =
    typeof body?.ownerMemberId === "string" && body.ownerMemberId.trim()
      ? body.ownerMemberId.trim().slice(0, 80)
      : (previous?.ownerMemberId ?? null);
  const share = await setAccountShare(
    workspaceId,
    accountId,
    visibility as AccountVisibility,
    ownerMemberId,
  );
  return NextResponse.json({ share });
});
