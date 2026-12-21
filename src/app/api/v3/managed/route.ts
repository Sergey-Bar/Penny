import { israelToday } from "@penny/core/dates";
import {
  createManagedPerson,
  listManagedPersons,
  managedPersonReminder,
  type ManagedPersonInput,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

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
      poaDate: typeof raw.poaDate === "string" ? raw.poaDate : null,
      poaStatus:
        poaStatus === "none" ||
        poaStatus === "active" ||
        poaStatus === "expired" ||
        poaStatus === "pending"
          ? poaStatus
          : "pending",
      reviewDate: typeof raw.reviewDate === "string" ? raw.reviewDate : null,
      notes: typeof raw.notes === "string" ? raw.notes : null,
    } as unknown as ManagedPersonInput);
    return { person };
  },
});
