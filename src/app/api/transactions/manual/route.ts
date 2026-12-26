import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getAppSettings, type SqlClient } from "@penny/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import { withIdempotency } from "@/server/lib/http/idempotency";
import { writeAudit } from "@/server/audit/audit";
import { z } from "zod";
import { readValidatedJson } from "@/server/lib/http/schemas";
import { EditError } from "@/server/lib/edit-error";
import {
  createManualTransaction,
  deleteManualTransaction,
  updateTransactionFields,
} from "@/server/db/queries/manual-transactions";

// A JSON number only: a numeric string used to be coerced by moneySchema, but the manual-entry
// contract requires rejecting it. Every other field is validated by createManualTransaction.
const manualBodySchema = z.object({ amount: z.number().optional() }).passthrough();
const memberIds = async (client: SqlClient, ws: number) =>
  (await getAppSettings(client, String(ws))).household.members.map((m) => m.id);
const idParam = (request: Request) => {
  const raw = new URL(request.url).searchParams.get("id") ?? "";
  const id = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(id) || id <= 0)
    throw new EditError("id is required");
  return id;
};
async function run(fn: () => unknown | Promise<unknown>) {
  try {
    return NextResponse.json(await fn());
  } catch (error) {
    if (error instanceof EditError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
}

/** Adds a manual expense or income. */
export const POST = handle("transactions/manual", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  return withIdempotency(request, ws, async () => {
    const body = await readValidatedJson(request, manualBodySchema);
    return run(async () => {
      if (
        typeof body.kind !== "string" ||
        typeof body.amount !== "number" ||
        typeof body.date !== "string" ||
        typeof body.description !== "string"
      )
        throw new EditError("kind, amount, date and description are required");
      const client = requireV3Database();
      const id = await createManualTransaction(ws, body, await memberIds(client, ws), client);
      await writeAudit({
        workspaceId: ws,
        actor: "local",
        action: "transaction.create",
        entityType: "transactions",
        entityId: id,
        after: body,
      });
      return { id };
    });
  });
});

/** Edits ?id=: all fields of a manual row; display fields only for a bank row. */
export const PATCH = handle("transactions/manual", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  return withIdempotency(request, ws, async () => {
    const body = await readValidatedJson(request, manualBodySchema);
    return run(async () => {
      const id = idParam(request);
      const client = requireV3Database();
      await updateTransactionFields(ws, id, body, await memberIds(client, ws), client);
      await writeAudit({
        workspaceId: ws,
        actor: "local",
        action: "transaction.update",
        entityType: "transactions",
        entityId: id,
        after: body,
      });
      return { success: true };
    });
  });
});

/** Deletes manual ?id=; returns the row so the client can offer undo (re-POST it). */
export const DELETE = handle("transactions/manual", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  return withIdempotency(request, ws, async () =>
    run(async () => {
      const id = idParam(request);
      const deleted = await deleteManualTransaction(ws, id, requireV3Database());
      await writeAudit({
        workspaceId: ws,
        actor: "local",
        action: "transaction.delete",
        entityType: "transactions",
        entityId: id,
        before: deleted,
      });
      return { deleted };
    }),
  );
});
