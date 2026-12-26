import { z } from "zod";
import { listEntitlementApplications, saveEntitlementApplication } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/finance360/applications",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    applications: await listEntitlementApplications(client, workspace.workspaceId),
  }),
});

const bodySchema = z.object({
  id: z.number().int().positive().optional(),
  entitlementId: z.number().int().positive(),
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

export const POST = defineRoute({
  route: "v3/finance360/applications",
  method: "POST",
  roles: ["admin", "editor"],
  body: bodySchema,
  handler: async ({ client, workspace, body }) => {
    try {
      return await saveEntitlementApplication(client, workspace.workspaceId, body);
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});
