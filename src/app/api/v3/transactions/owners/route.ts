import {
  getAccountNumbers,
  getAppSettings,
  getOwnerRows,
  getWorkspaceSettingRows,
  setWorkspaceSettingValue,
} from "@penny/db";
import { isValidOwner, ownerSummary } from "@/lib/tags";
import { isISODate } from "@penny/core/dates";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

function parseOwners(raw: string | undefined, memberIds: string[]): Record<string, string> {
  try {
    const parsed = JSON.parse(raw ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed).filter(([, v]) => isValidOwner(v, memberIds)),
    ) as Record<string, string>;
  } catch {
    return {};
  }
}

export const GET = defineRoute({
  route: "v3/transactions/owners",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const q = new URL(request.url).searchParams;
    const rawFrom = q.get("from");
    const rawTo = q.get("to");
    if ((rawFrom !== null && !isISODate(rawFrom)) || (rawTo !== null && !isISODate(rawTo)))
      throw new ApiError("from and to must be YYYY-MM-DD", 400, "bad_request");
    const settings = await getAppSettings(client, workspace.workspaceId);
    const members = (settings.household as { members: { id: string; role: string }[] }).members;
    const memberIds = members.map((m) => m.id);
    const settingRows = await getWorkspaceSettingRows(client, workspace.workspaceId);
    const accountOwners = parseOwners(settingRows.account_owners, memberIds);
    const rows = await getOwnerRows(
      client,
      workspace.workspaceId,
      rawFrom ?? "0000",
      rawTo ?? "9999",
    );
    return {
      accountOwners,
      accounts: await getAccountNumbers(client, workspace.workspaceId),
      summary: ownerSummary(
        rows as never,
        accountOwners,
        memberIds,
        members.filter((m) => m.role !== "child").map((m) => m.id),
      ),
    };
  },
});

export const PUT = defineRoute({
  route: "v3/transactions/owners",
  method: "PUT",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as { accountNumber?: unknown; owner?: unknown };
    const settings = await getAppSettings(client, workspace.workspaceId);
    const memberIds = (settings.household as { members: { id: string }[] }).members.map(
      (m) => m.id,
    );
    if (
      typeof raw.accountNumber !== "string" ||
      raw.accountNumber.length === 0 ||
      raw.accountNumber.length > 64
    )
      throw new ApiError("accountNumber is required", 400, "bad_request");
    if (raw.owner !== null && !isValidOwner(raw.owner, memberIds))
      throw new ApiError("owner must be a household member, shared, or null", 400, "bad_request");
    const settingRows = await getWorkspaceSettingRows(client, workspace.workspaceId);
    const next = parseOwners(settingRows.account_owners, memberIds);
    if (raw.owner === null) delete next[raw.accountNumber];
    else next[raw.accountNumber] = raw.owner;
    await setWorkspaceSettingValue(
      client,
      workspace.workspaceId,
      "account_owners",
      JSON.stringify(next),
      "transactions.owners.update",
      "setting",
      "account_owners",
    );
    return { accountOwners: next };
  },
});
