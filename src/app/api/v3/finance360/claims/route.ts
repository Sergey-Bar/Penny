import { z } from "zod";
import { listInsuranceClaims, saveInsuranceClaim } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/finance360/claims",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    claims: await listInsuranceClaims(client, workspace.workspaceId),
  }),
});

const bodySchema = z.object({
  id: z.number().int().positive().optional(),
  policyId: z.number().int().positive(),
  status: z
    .enum(["draft", "submitted", "in_review", "approved", "denied", "paid", "closed"])
    .optional(),
  eventDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  submittedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  amountClaimed: z.number().nonnegative().nullable().optional(),
  amountPaid: z.number().nonnegative().nullable().optional(),
  documents: z.array(z.unknown()).max(100).optional(),
  nextStep: z.string().trim().max(300).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const POST = defineRoute({
  route: "v3/finance360/claims",
  method: "POST",
  roles: ["admin", "editor"],
  body: bodySchema,
  handler: async ({ client, workspace, body }) => {
    try {
      return await saveInsuranceClaim(client, workspace.workspaceId, body);
    } catch (error) {
      return rethrowDomain(error);
    }
  },
});
