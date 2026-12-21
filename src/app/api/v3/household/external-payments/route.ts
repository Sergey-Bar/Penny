import {
  createExternalPayment,
  externalPaymentSummary,
  listExternalPayments,
  type ExternalPaymentInput,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

export const GET = defineRoute({
  route: "v3/household/external-payments",
  method: "GET",
  handler: async ({ client, workspace }) => ({
    payments: await listExternalPayments(client, workspace.workspaceId),
    summary: await externalPaymentSummary(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/household/external-payments",
  method: "POST",
  idempotent: true,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new ApiError("invalid JSON", 400, "bad_request");
    const payment = await createExternalPayment(
      client,
      workspace.workspaceId,
      body as unknown as ExternalPaymentInput,
    );
    if (!payment) throw new ApiError("invalid payment", 400, "bad_request");
    return payment;
  },
});
