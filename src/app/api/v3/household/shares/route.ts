import { getHouseholdShares, setAccountShare, type AccountVisibility } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { safePositiveInt } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";
const VISIBILITIES: AccountVisibility[] = ["private", "totals", "shared"];

export const GET = defineRoute({
  route: "v3/household/shares",
  method: "GET",
  handler: async ({ client, workspace }) => getHouseholdShares(client, workspace.workspaceId),
});

export const PUT = defineRoute({
  route: "v3/household/shares",
  method: "PUT",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as {
      accountId?: unknown;
      visibility?: unknown;
      ownerMemberId?: unknown;
    };
    const accountId = safePositiveInt(raw.accountId);
    if (accountId == null) throw new ApiError("accountId is required", 400, "bad_request");
    if (!VISIBILITIES.includes(raw.visibility as AccountVisibility))
      throw new ApiError("invalid visibility", 400, "bad_request");
    const ownerMemberId =
      typeof raw.ownerMemberId === "string" && raw.ownerMemberId.trim()
        ? raw.ownerMemberId.trim().slice(0, 80)
        : undefined;
    const share = await setAccountShare(
      client,
      workspace.workspaceId,
      accountId,
      raw.visibility as AccountVisibility,
      ownerMemberId,
    );
    if (!share) throw new ApiError("account not found", 404, "not_found");
    return { share };
  },
});
