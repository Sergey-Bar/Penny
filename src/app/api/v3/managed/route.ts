import { isISODate, israelToday } from "@penny/core/dates";
import {
  createManagedPerson,
  listManagedPersons,
  managedPersonReminder,
  type ManagedPersonInput,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

function dateField(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "string" && isISODate(value)) return value;
  throw new ApiError(`${field} must be YYYY-MM-DD`, 400, "bad_request");
}

export const GET = defineRoute({
  route: "v3/managed",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    people: (await listManagedPersons(client, workspace.workspaceId)).map((person) => ({
      ...person,
      reminder: managedPersonReminder(person, israelToday()),
    })),
  }),
});

export const POST = defineRoute({
  route: "v3/managed",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as Record<string, unknown>;
    const personName = typeof raw.personName === "string" ? raw.personName : "";
    if (!personName.trim()) throw new ApiError("personName is required", 400, "bad_request");
    const role = raw.guardianRole;
    const poaStatus = raw.poaStatus;
    const person = await createManagedPerson(client, workspace.workspaceId, {
      personName,
      guardianUserId: null,
      guardianRole: role === "viewer" || role === "editor" ? role : "guardian",
      poaDate: dateField(raw.poaDate, "poaDate"),
      poaStatus:
        poaStatus === "none" ||
        poaStatus === "active" ||
        poaStatus === "expired" ||
        poaStatus === "pending"
          ? poaStatus
          : "pending",
      reviewDate: dateField(raw.reviewDate, "reviewDate"),
      notes: typeof raw.notes === "string" ? raw.notes : null,
    } as unknown as ManagedPersonInput);
    return { person };
  },
});
