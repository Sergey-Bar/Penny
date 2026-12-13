import { NextResponse } from "next/server";
import { setTransactionCategory } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const POST = handle(
  "v3/transactions/[id]/category",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const db = v3Database();
    if (!db) {
      return NextResponse.json(
        { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
        { status: 503 },
      );
    }
    const { id } = await params;
    const transactionId = Number(id);
    const body = (await request.json().catch(() => null)) as { categoryId?: unknown } | null;
    const categoryId = Number(body?.categoryId);
    if (
      !Number.isSafeInteger(transactionId) ||
      transactionId <= 0 ||
      !Number.isSafeInteger(categoryId) ||
      categoryId <= 0
    ) {
      return NextResponse.json(
        { error: "id and categoryId are required", code: "bad_request" },
        { status: 400 },
      );
    }
    try {
      const updated = await setTransactionCategory(
        db,
        v3WorkspaceId(request),
        transactionId,
        categoryId,
      );
      if (!updated) {
        return NextResponse.json(
          { error: "Unknown transaction or category", code: "not_found" },
          { status: 404 },
        );
      }
      return NextResponse.json({ success: true });
    } catch (error) {
      throw error;
    }
  },
);
