import { z } from "zod";
import { listEntitlementApplications, saveEntitlementApplication } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { numericId, rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  status: z.enum([
    "not_started",
    "documents_ready",
    "submitted",
    "waiting",
    "approved",
    "denied",
    "paid",
  ]),
  documents: z.array(z.unknown()).max(100).optional(),
  reference: z.string().trim().max(120).nullable().optional(),
  deadline: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  submittedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  followUpAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const PATCH = defineRoute({
  route: "v3/finance360/applications/[id]",
  method: "PATCH",
  roles: ["admin", "editor"],
  body: patchSchema,
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  handler: async ({ client, workspace, params, body }) => {
    const id = numericId(params.id);
    const existing = (await listEntitlementApplications(client, workspace.workspaceId)).find(
      (row) => row.id === id,
    );
    if (!existing) throw new ApiError("Application not found", 404, "not-found");
    try {
      return await saveEntitlementApplication(client, workspace.workspaceId, {
        ...body,
        id,
        entitlementId: existing.entitlementId,
      });
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});
