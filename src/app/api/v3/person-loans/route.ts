import {
  addPersonLoanEvent,
  createPersonLoan,
  deletePersonLoan,
  deletePersonLoanEvent,
  getPersonLoans,
  updatePersonLoan,
} from "@penny/db";
import { parsePersonLoanEventInput, parsePersonLoanInput } from "@/lib/person-loans";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { safePositiveInt } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/person-loans",
  method: "GET",
  handler: async ({ client, workspace }) => getPersonLoans(client, workspace.workspaceId),
});

export const POST = defineRoute({
  route: "v3/person-loans",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new ApiError("invalid body", 400, "bad_request");
    const { loan, event } = body as { loan?: unknown; event?: unknown };
    if (event !== undefined) {
      const parsed = parsePersonLoanEventInput(event);
      if (typeof parsed === "string") throw new ApiError(parsed, 400, "bad_request");
      if ((await addPersonLoanEvent(client, workspace.workspaceId, parsed)) == null)
        throw new ApiError("loan not found", 404, "not_found");
      return getPersonLoans(client, workspace.workspaceId);
    }
    const parsed = parsePersonLoanInput(loan);
    if (typeof parsed === "string") throw new ApiError(parsed, 400, "bad_request");
    await createPersonLoan(client, workspace.workspaceId, parsed);
    return getPersonLoans(client, workspace.workspaceId);
  },
});

export const PATCH = defineRoute({
  route: "v3/person-loans",
  method: "PATCH",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = ((body ?? {}) as { loan?: unknown }).loan;
    const id = safePositiveInt((raw as { id?: unknown } | null)?.id);
    if (id == null) throw new ApiError("loan id is required", 400, "bad_request");
    const parsed = parsePersonLoanInput(raw);
    if (typeof parsed === "string") throw new ApiError(parsed, 400, "bad_request");
    if (!(await updatePersonLoan(client, workspace.workspaceId, id, parsed)))
      throw new ApiError("loan not found", 404, "not_found");
    return getPersonLoans(client, workspace.workspaceId);
  },
});

export const DELETE = defineRoute({
  route: "v3/person-loans",
  method: "DELETE",
  idempotent: true,
  handler: async ({ client, workspace, request }) => {
    const q = new URL(request.url).searchParams;
    const eventId = safePositiveInt(q.get("eventId"));
    if (eventId != null) {
      if (!(await deletePersonLoanEvent(client, workspace.workspaceId, eventId)))
        throw new ApiError("event not found", 404, "not_found");
      return getPersonLoans(client, workspace.workspaceId);
    }
    const id = safePositiveInt(q.get("id"));
    if (id == null) throw new ApiError("id or eventId is required", 400, "bad_request");
    if (!(await deletePersonLoan(client, workspace.workspaceId, id)))
      throw new ApiError("loan not found", 404, "not_found");
    return getPersonLoans(client, workspace.workspaceId);
  },
});
