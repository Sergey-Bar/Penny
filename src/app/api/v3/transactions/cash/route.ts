import {
  getAppSettings,
  deleteCashExpense,
  getWalletRows,
  insertCashExpense,
  type SqlClient,
} from "@penny/db";
import { israelToday, addDays } from "@penny/core/dates";
import { isValidOwner, WALLET_DAYS, walletBalance } from "@/lib/tags";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

async function memberIdsOf(client: SqlClient, workspaceId: string): Promise<string[]> {
  const settings = await getAppSettings(client, workspaceId);
  return (settings.household as unknown as { members: { id: string }[] }).members.map((m) => m.id);
}

export const GET = defineRoute({
  route: "v3/transactions/cash",
  method: "GET",
  handler: async ({ client, workspace }) => {
    const from = addDays(israelToday(), -WALLET_DAYS);
    return {
      days: WALLET_DAYS,
      ...walletBalance((await getWalletRows(client, workspace.workspaceId, from)) as never),
    };
  },
});

export const POST = defineRoute({
  route: "v3/transactions/cash",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as { amount?: unknown; description?: unknown; owner?: unknown };
    const amount = raw.amount;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 1e7)
      throw new ApiError("amount must be a positive number", 400, "bad_request");
    const description =
      typeof raw.description === "string" ? raw.description.trim().slice(0, 80) : "";
    let owner: string | null = null;
    if (raw.owner != null) {
      if (!isValidOwner(raw.owner, await memberIdsOf(client, workspace.workspaceId)))
        throw new ApiError("invalid owner", 400, "bad_request");
      owner = raw.owner;
    }
    const id = await insertCashExpense(
      client,
      workspace.workspaceId,
      Math.round(amount * 100) / 100,
      description || "מזומן",
      israelToday(),
      owner,
    );
    return { id };
  },
});

export const DELETE = defineRoute({
  route: "v3/transactions/cash",
  method: "DELETE",
  idempotent: true,
  handler: async ({ client, workspace, request }) => {
    const id = positiveIdString(new URL(request.url).searchParams.get("id"));
    if (id == null) throw new ApiError("invalid id", 400, "bad_request");
    const ok = await deleteCashExpense(client, workspace.workspaceId, id);
    if (!ok) throw new ApiError("not found", 404, "not_found");
    return { success: true };
  },
});
