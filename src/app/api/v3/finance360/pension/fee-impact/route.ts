import { z } from "zod";
import { defineRoute } from "@/server/v3/http/define-route";
import { feeImpactForWorkspace } from "@/server/v3/finance360/service";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  currentBalance: z.number().min(0).max(1e10),
  monthlyDeposit: z.number().min(0).max(1e8).optional(),
  years: z.number().min(0.1).max(60),
  currentFeePct: z.number().min(0).max(20),
  candidateFeePct: z.number().min(0).max(20),
  annualReturnPct: z.number().min(-20).max(50).optional(),
});

export const POST = defineRoute({
  route: "v3/finance360/pension/fee-impact",
  method: "POST",
  roles: ["admin", "editor", "viewer"],
  body: bodySchema,
  idempotent: false,
  handler: async ({ body }) => feeImpactForWorkspace(body),
});
