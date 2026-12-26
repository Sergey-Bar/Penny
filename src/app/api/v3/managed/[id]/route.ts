import { isISODate, israelToday } from "@penny/core/dates";
import { getManagedPerson, managedPersonReminder, updateManagedPerson } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

function dateField(value: unknown, field: string): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === "string" && isISODate(value)) return value;
  throw new ApiError(`${field} must be YYYY-MM-DD`, 400, "bad_request");
}

async function idOf(params: Record<string, string>): Promise<number> {
  const id = positiveIdString(params.id);
  if (id == null) throw new ApiError("bad id", 400, "bad_request");
  return id;
}

export const GET = defineRoute({
  route: "v3/managed/[id]",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const id = await idOf(params);
    const person = await getManagedPerson(client, workspace.workspaceId, id);
    if (!person) throw new ApiError("not found", 404, "not_found");
    return { person, reminder: managedPersonReminder(person, israelToday()) };
  },
});

export const PATCH = defineRoute({
  route: "v3/managed/[id]",
  method: "PATCH",
  idempotent: true,
  handler: async ({ client, workspace, params, body }) => {
    const id = await idOf(params);
    if (!(await getManagedPerson(client, workspace.workspaceId, id)))
      throw new ApiError("not found", 404, "not_found");
    const raw = (body ?? {}) as Record<string, unknown>;
    const role = raw.guardianRole;
    const status = raw.poaStatus;
    const person = await updateManagedPerson(client, workspace.workspaceId, id, {
      guardianRole:
        role === "viewer" || role === "editor" || role === "guardian" ? role : undefined,
      poaDate: dateField(raw.poaDate, "poaDate"),
      poaStatus:
        status === "none" || status === "active" || status === "expired" || status === "pending"
          ? status
          : undefined,
      reviewDate: dateField(raw.reviewDate, "reviewDate"),
      notes: typeof raw.notes === "string" ? raw.notes : undefined,
    });
    if (!person) throw new ApiError("not found", 404, "not_found");
    return { person };
  },
});
