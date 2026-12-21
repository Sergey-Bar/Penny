import {
  createImportAccount,
  listImportAccounts,
  mergeImportAccounts,
  resolveImportAccount,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/import/accounts",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    accounts: await listImportAccounts(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/import/accounts",
  method: "POST",
  roles: ["admin", "editor"],
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as Record<string, unknown>;
    if (raw.action === "merge") {
      const sourceId = Number(raw.sourceId);
      const targetId = Number(raw.targetId);
      if (!Number.isInteger(sourceId) || !Number.isInteger(targetId))
        throw new ApiError("sourceId and targetId are required", 400, "bad_json");
      return mergeImportAccounts(client, workspace.workspaceId, sourceId, targetId);
    }
    if (raw.action === "resolve") {
      const resolved = await resolveImportAccount(client, workspace.workspaceId, {
        provider: typeof raw.provider === "string" ? raw.provider : null,
        kind: raw.kind === "bank" || raw.kind === "card" || raw.kind === "other" ? raw.kind : null,
        number: typeof raw.number === "string" ? raw.number : null,
        label: typeof raw.label === "string" ? raw.label : null,
        currency: typeof raw.currency === "string" ? raw.currency : null,
        create: raw.create === true,
      });
      if (!resolved) throw new ApiError("Account not found", 404, "notFound");
      return resolved;
    }
    if (!raw.label && !raw.number)
      throw new ApiError("label or number is required", 400, "bad_json");
    return createImportAccount(client, workspace.workspaceId, {
      provider: typeof raw.provider === "string" ? raw.provider : "file",
      kind: raw.kind === "card" || raw.kind === "other" ? raw.kind : "bank",
      number: typeof raw.number === "string" ? raw.number : "",
      label: typeof raw.label === "string" ? raw.label : "",
      currency: typeof raw.currency === "string" ? raw.currency : "ILS",
    });
  },
});
