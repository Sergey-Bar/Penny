import { getAppSettings, getChildRows, getWorkspaceSettingRows } from "@penny/db";
import { childSummary } from "@/lib/kids";
import { effectiveOwner, type AccountOwners } from "@/lib/tags";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/transactions/kids",
  method: "GET",
  handler: async ({ client, workspace, request }) => {
    const q = new URL(request.url).searchParams;
    const member = q.get("member");
    const month = q.get("month") ?? "";
    const settings = await getAppSettings(client, workspace.workspaceId);
    const child = (settings.household as { members: { id: string; role: string }[] }).members.find(
      (m) => m.id === member && m.role === "child",
    );
    if (!child || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
      throw new ApiError("child member and month required", 400, "bad_request");
    const settingRows = await getWorkspaceSettingRows(client, workspace.workspaceId);
    let accountOwners: AccountOwners = {};
    try {
      accountOwners = JSON.parse(settingRows.account_owners ?? "{}") as AccountOwners;
    } catch {
      accountOwners = {};
    }
    const year = month.slice(0, 4);
    const rows = (
      await getChildRows(client, workspace.workspaceId, `${year}-01-01`, `${year}-12-31`)
    ).filter((r) => effectiveOwner(r.owner, r.accountNumber, accountOwners) === child.id);
    return {
      child,
      summary: childSummary(rows as never, month),
      transactions: rows
        .filter((r) => r.date.startsWith(month))
        .map(({ id, date, amount, description, category }) => ({
          id,
          date,
          amount,
          description,
          category,
        })),
    };
  },
});
