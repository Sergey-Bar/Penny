import { z } from "zod";
import { getConnection, updateConnection } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { numericId, rethrowDomain } from "@/server/v3/finance360/http";
import { readRiseUpSnapshot } from "@/server/riseup/sync";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  /** RiseUp PAT supplied for this one sync call; never stored in the connection row. */
  apiToken: z.string().trim().max(300).optional(),
  baseUrl: z.string().url().max(300).optional(),
  benchmarks: z.boolean().optional(),
  budgetDate: z
    .string()
    .regex(/^\d{4}-\d{2}(-\d{2})?$/)
    .optional(),
  versionSince: z.string().trim().max(80).optional(),
});

/**
 * Syncs one connection through its registered adapter. RiseUp reads every documented read endpoint
 * with the supplied PAT (no write scope). Connections that sync through the existing pipeline are
 * marked as delegated; a provider without an adapter returns a clear unsupported result.
 */
export const POST = defineRoute({
  route: "v3/finance360/connections/[id]/sync",
  method: "POST",
  roles: ["admin", "editor"],
  body: bodySchema,
  idempotent: false,
  handler: async ({ client, workspace, params, body }) => {
    const id = numericId(params.id);
    const connection = await getConnection(client, workspace.workspaceId, id);
    if (!connection) throw new ApiError("Connection not found", 404, "not-found");
    const now = new Date().toISOString();
    try {
      if (connection.provider === "riseup") {
        if (!body.apiToken) {
          const updated = await updateConnection(client, workspace.workspaceId, id, {
            status: "needs_credential_update",
            lastSyncAt: now,
            metadata: { ...connection.metadata, lastError: "missing_riseup_token" },
          });
          return {
            ok: false,
            code: "needs_credential_update",
            message: "A RiseUp personal access token is required for this sync.",
            connection: updated,
          };
        }
        const credentials: Record<string, string> = { apiToken: body.apiToken };
        if (body.baseUrl) credentials.baseUrl = body.baseUrl;
        const snapshot = await readRiseUpSnapshot(workspace.workspaceId, credentials, {
          benchmarks: body.benchmarks === true,
          budgetDate: body.budgetDate,
          versionSince: body.versionSince,
        });
        const unauthorized = snapshot.endpoints.some((row) => row.code === "unauthorized");
        const status = unauthorized
          ? "expired"
          : snapshot.ok
            ? "active"
            : "needs_credential_update";
        const updated = await updateConnection(client, workspace.workspaceId, id, {
          status,
          lastSyncAt: now,
          lastSuccessAt: snapshot.ok ? now : connection.lastSuccessAt,
          scopes: snapshot.partialScopes.length > 0 ? connection.scopes : connection.scopes,
          metadata: {
            ...connection.metadata,
            partialScopes: snapshot.partialScopes,
            endpointOk: snapshot.endpoints.filter((row) => row.ok).map((row) => row.endpoint),
            warnings: snapshot.warnings,
          },
        });
        return {
          ok: snapshot.ok,
          code: unauthorized
            ? "unauthorized"
            : snapshot.partialScopes.length > 0
              ? "partial_scopes"
              : snapshot.ok
                ? "ok"
                : "failed",
          tokenRef: snapshot.tokenRef,
          warnings: snapshot.warnings,
          endpoints: snapshot.endpoints,
          connection: updated,
        };
      }
      const pipelineProviders = new Set([
        "wise",
        "paypal",
        "ibkr",
        "financy",
        "moneytor",
        "shavve",
        "crypto",
        "openBanking",
      ]);
      if (pipelineProviders.has(connection.provider)) {
        const updated = await updateConnection(client, workspace.workspaceId, id, {
          status: "active",
          lastSyncAt: now,
          lastSuccessAt: now,
        });
        return {
          ok: true,
          code: "delegated",
          message: "This provider syncs through the existing sync pipeline.",
          connection: updated,
        };
      }
      throw new ApiError(
        "No sync adapter is registered for this provider",
        422,
        "unsupported_provider",
      );
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});
