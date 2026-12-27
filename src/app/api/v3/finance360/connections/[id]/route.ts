import { z } from "zod";
import { deleteConnection, getConnection, updateConnection } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { numericId, rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/finance360/connections/[id]",
  method: "GET",
  handler: async ({ client, workspace, params }) => {
    const connection = await getConnection(client, workspace.workspaceId, numericId(params.id));
    if (!connection) throw new ApiError("Connection not found", 404, "not-found");
    return connection;
  },
});

const patchSchema = z.object({
  engine: z.string().trim().max(80).nullable().optional(),
  label: z.string().trim().max(80).optional(),
  status: z
    .enum([
      "active",
      "expiring_soon",
      "expired",
      "reconnecting",
      "needs_credential_update",
      "consent_revoked",
      "unavailable",
      "unsupported",
    ])
    .optional(),
  scopes: z.array(z.string().trim().min(1).max(80)).max(40).optional(),
  tokenExpiresAt: z.string().datetime().nullable().optional(),
  consentExpiresAt: z.string().datetime().nullable().optional(),
  lastSyncAt: z.string().datetime().nullable().optional(),
  lastSuccessAt: z.string().datetime().nullable().optional(),
  licenceLabel: z.string().trim().max(200).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const PATCH = defineRoute({
  route: "v3/finance360/connections/[id]",
  method: "PATCH",
  roles: ["admin", "editor"],
  body: patchSchema,
  handler: async ({ client, workspace, params, body }) => {
    try {
      const updated = await updateConnection(
        client,
        workspace.workspaceId,
        numericId(params.id),
        body,
      );
      if (!updated) throw new ApiError("Connection not found", 404, "not-found");
      return updated;
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});

/** Revoking removes the connection and detaches its account bindings; imported history stays. */
export const DELETE = defineRoute({
  route: "v3/finance360/connections/[id]",
  method: "DELETE",
  roles: ["admin", "editor"],
  handler: async ({ client, workspace, params }) => {
    const revoked = await deleteConnection(client, workspace.workspaceId, numericId(params.id));
    if (!revoked) throw new ApiError("Connection not found", 404, "not-found");
    return { revoked: true };
  },
});
