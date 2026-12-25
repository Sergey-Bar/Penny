import { getManagedPerson, managedPersonReport } from "@penny/db";
import { isISODate, israelToday } from "@penny/core/dates";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";
import { finiteOrZero } from "@/lib/finite";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/managed/[id]/report",
  method: "GET",
  handler: async ({ client, workspace, params, request }) => {
    const id = positiveIdString(params.id);
    if (id == null) throw new ApiError("bad id", 400, "bad_request");
    const person = await getManagedPerson(client, workspace.workspaceId, id);
    if (!person) throw new ApiError("not found", 404, "not_found");
    const q = new URL(request.url).searchParams;
    const year = israelToday().slice(0, 4);
    const from = q.get("from") ?? `${year}-01-01`;
    const to = q.get("to") ?? `${year}-12-31`;
    if (!isISODate(from) || !isISODate(to))
      throw new ApiError("from and to must be YYYY-MM-DD", 400, "bad_request");
    const opening = Number(q.get("openingBalance") ?? 0);
    return managedPersonReport(
      client,
      workspace.workspaceId,
      person,
      from,
      to,
      finiteOrZero(opening),
    );
  },
});
