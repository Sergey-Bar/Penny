import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { EditError } from "@/server/lib/edit-error";
import { withIdempotency } from "@/server/lib/http/idempotency";
import { requireV3Database } from "@/server/v3/db";
import { editTransactions, isDomainError } from "@penny/db";

export const POST = handle("transactions/edit", async (request: Request) => {
  const ws = getWorkspaceIdFromRequest(request);
  return withIdempotency(request, ws, async () => {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body))
      return NextResponse.json({ error: "Invalid edit" }, { status: 400 });
    const input = body as Record<string, unknown>;
    if (typeof input.undo !== "string" && !Array.isArray(input.ids))
      return NextResponse.json({ error: "Choose 1–200 transactions" }, { status: 400 });
    try {
      return NextResponse.json(await editTransactions(requireV3Database(), String(ws), input));
    } catch (error) {
      if (isDomainError(error)) throw new EditError(error.message, error.status);
      throw error;
    }
  });
});
