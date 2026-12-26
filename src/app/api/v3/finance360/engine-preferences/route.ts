import { z } from "zod";
import { deleteEnginePreference, listEnginePreferences, setEnginePreference } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { numericId, rethrowDomain } from "@/server/v3/finance360/http";
import { validateEnginePreference } from "@/server/scrapers/engines";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/finance360/engine-preferences",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    preferences: await listEnginePreferences(client, workspace.workspaceId),
  }),
});

const putSchema = z.object({
  provider: z.string().trim().min(1).max(60),
  profileId: z.number().int().positive().nullable().optional(),
  chosenEngine: z.string().trim().min(1).max(80),
  fallbackOrder: z.array(z.string().trim().max(80)).max(10).optional(),
  dryRunReference: z.string().trim().max(200).nullable().optional(),
});

export const PUT = defineRoute({
  route: "v3/finance360/engine-preferences",
  method: "PUT",
  roles: ["admin", "editor"],
  body: putSchema,
  handler: async ({ client, workspace, body }) => {
    const problems = validateEnginePreference(body);
    if (problems.length > 0) {
      throw new ApiError(
        problems.map((p) => `${p.field}: ${p.problem}`).join("; "),
        400,
        "validation_failed",
      );
    }
    try {
      return await setEnginePreference(client, workspace.workspaceId, body);
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});

const deleteQuerySchema = z.object({ id: z.string().regex(/^\d+$/) });

export const DELETE = defineRoute({
  route: "v3/finance360/engine-preferences",
  method: "DELETE",
  roles: ["admin", "editor"],
  query: deleteQuerySchema,
  handler: async ({ client, workspace, query }) => {
    const deleted = await deleteEnginePreference(
      client,
      workspace.workspaceId,
      numericId(query.id),
    );
    if (!deleted) throw new ApiError("Engine preference not found", 404, "not-found");
    return { deleted: true };
  },
});
