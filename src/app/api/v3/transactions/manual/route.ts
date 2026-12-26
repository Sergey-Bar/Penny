import { z } from "zod";
import { isISODate } from "@penny/core/dates";
import {
  createManualTransaction,
  deleteManualTransaction,
  getAppSettings,
  updateTransactionFields,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const manualTransactionSchema = z.object({
  accountNumber: z.string().trim().min(1).max(100),
  date: z.string().refine(isISODate, "expected YYYY-MM-DD"),
  description: z.string().trim().min(1).max(500),
  amount: z.string().min(1).max(40),
  kind: z.enum(["expense", "income"]),
  categoryId: z
    .number()
    .int()
    .positive()
    .refine((value) => Number.isSafeInteger(value), "invalid category")
    .nullish(),
});

export const POST = defineRoute({
  route: "v3/transactions/manual",
  method: "POST",
  roles: ["admin", "editor"],
  body: manualTransactionSchema,
  status: 201,
  handler: async ({ client, workspace, body }) => {
    return createManualTransaction(client, workspace.workspaceId, {
      accountNumber: body.accountNumber,
      date: body.date,
      description: body.description,
      amount: body.amount,
      kind: body.kind,
      categoryId: body.categoryId ?? null,
    });
  },
});

export const PATCH = defineRoute({
  route: "v3/transactions/manual",
  method: "PATCH",
  roles: ["admin", "editor"],
  idempotent: true,
  handler: async ({ client, workspace, request, body }) => {
    const id = positiveIdString(new URL(request.url).searchParams.get("id"));
    if (id == null) throw new ApiError("id is required", 400, "bad_request");
    const settings = await getAppSettings(client, workspace.workspaceId);
    const memberIds = (settings.household as { members: { id: string }[] }).members.map(
      (m) => m.id,
    );
    await updateTransactionFields(
      client,
      workspace.workspaceId,
      id,
      (body ?? {}) as Record<string, unknown>,
      memberIds,
    );
    return { success: true };
  },
});

export const DELETE = defineRoute({
  route: "v3/transactions/manual",
  method: "DELETE",
  roles: ["admin", "editor"],
  idempotent: true,
  handler: async ({ client, workspace, request }) => {
    const id = positiveIdString(new URL(request.url).searchParams.get("id"));
    if (id == null) throw new ApiError("id is required", 400, "bad_request");
    const deleted = await deleteManualTransaction(client, workspace.workspaceId, id);
    return { deleted };
  },
});
