import { z } from "zod";
import { getPolicyTerms, upsertPolicyTerms } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { numericId, rethrowDomain } from "@/server/v3/finance360/http";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ policyId: z.string().regex(/^\d+$/) });

export const GET = defineRoute({
  route: "v3/finance360/insurance/[policyId]/terms",
  method: "GET",
  params: paramsSchema,
  handler: async ({ client, workspace, params }) => {
    const policyId = numericId(params.policyId, "policyId");
    const terms = await getPolicyTerms(client, workspace.workspaceId, policyId);
    return { terms };
  },
});

const putSchema = z.object({
  memberId: z.number().int().positive().nullable().optional(),
  sumInsured: z.number().nonnegative().nullable().optional(),
  deductible: z.number().nonnegative().nullable().optional(),
  waitingPeriod: z.string().trim().max(120).nullable().optional(),
  exclusions: z.array(z.unknown()).max(100).optional(),
  indexation: z.string().trim().max(120).nullable().optional(),
  taxRecognition: z.string().trim().max(120).nullable().optional(),
  linkedObligation: z.string().trim().max(200).nullable().optional(),
  beneficiary: z.string().trim().max(120).nullable().optional(),
  renewalDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  terms: z.record(z.string(), z.unknown()).optional(),
});

export const PUT = defineRoute({
  route: "v3/finance360/insurance/[policyId]/terms",
  method: "PUT",
  roles: ["admin", "editor"],
  body: putSchema,
  params: paramsSchema,
  handler: async ({ client, workspace, params, body }) => {
    const policyId = numericId(params.policyId, "policyId");
    try {
      return await upsertPolicyTerms(client, workspace.workspaceId, policyId, body);
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        (error as { code?: string }).code === "not-found"
      ) {
        throw new ApiError("Policy not found", 404, "not-found");
      }
      return rethrowDomain(error);
    }
  },
});
