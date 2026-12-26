import { z } from "zod";
import { createConnection, listConnections } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/finance360/connections",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    connections: await listConnections(client, workspace.workspaceId),
  }),
});

const bodySchema = z.object({
  provider: z.string().trim().min(1).max(60),
  engine: z.string().trim().max(80).nullable().optional(),
  label: z.string().trim().max(80).optional(),
  authKind: z.enum(["oauth", "jwt", "api_key", "token", "mcp", "user_pat", "scraper", "none"]),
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
  sourceTier: z.enum(["core_israeli", "core_api", "byop", "interop"]).optional(),
  licenceLabel: z.string().trim().max(200).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const POST = defineRoute({
  route: "v3/finance360/connections",
  method: "POST",
  roles: ["admin", "editor"],
  body: bodySchema,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    try {
      return await createConnection(client, workspace.workspaceId, body);
    } catch (error) {
      if (error instanceof Error && /already exists/.test(error.message)) {
        throw new ApiError(error.message, 409, "conflict");
      }
      return rethrowDomain(error);
    }
  },
});
