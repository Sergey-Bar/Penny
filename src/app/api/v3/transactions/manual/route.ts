import { NextResponse } from "next/server";
import { createManualTransaction } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const POST = handle("v3/transactions/manual", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    accountNumber?: unknown;
    date?: unknown;
    description?: unknown;
    amount?: unknown;
    kind?: unknown;
    categoryId?: unknown;
  } | null;
  if (
    typeof body?.accountNumber !== "string" ||
    typeof body.date !== "string" ||
    typeof body.description !== "string" ||
    typeof body.amount !== "string" ||
    (body.kind !== "expense" && body.kind !== "income")
  ) {
    return NextResponse.json(
      {
        error: "accountNumber, date, description, amount and kind are required",
        code: "bad_request",
      },
      { status: 400 },
    );
  }
  const categoryId = Number(body.categoryId);
  const result = await createManualTransaction(db, v3WorkspaceId(request), {
    accountNumber: body.accountNumber,
    date: body.date,
    description: body.description,
    amount: body.amount,
    kind: body.kind,
    categoryId: Number.isSafeInteger(categoryId) && categoryId > 0 ? categoryId : null,
  });
  return NextResponse.json(result, { status: 201 });
});
