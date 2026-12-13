import { NextResponse } from "next/server";
import { listTransactions, type TransactionFilter } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("v3/transactions", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const url = new URL(request.url);
  const number = (name: string) => {
    const raw = url.searchParams.get(name);
    if (!raw || !/^\d+$/.test(raw)) return undefined;
    return Number(raw);
  };
  const kind = url.searchParams.get("kind");
  const filter: TransactionFilter = {
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
    categoryId: number("category") ?? number("categoryId"),
    kind: kind === "expense" || kind === "income" || kind === "transfer" ? kind : undefined,
    owner: url.searchParams.get("owner") ?? undefined,
    account: url.searchParams.get("account") ?? undefined,
    hidden: url.searchParams.get("hidden") === "1",
    limit: number("limit"),
    offset: number("offset"),
  };
  try {
    return NextResponse.json(await listTransactions(db, v3WorkspaceId(request), filter));
  } catch (error) {
    throw error;
  }
});
