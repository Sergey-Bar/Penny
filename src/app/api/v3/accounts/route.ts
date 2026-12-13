import { NextResponse } from "next/server";
import { listAccounts } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("v3/accounts", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  return NextResponse.json(await listAccounts(db, v3WorkspaceId(request)));
});
import { createAccount } from "@penny/db";

export const POST = handle("v3/accounts", async (request: Request) => {
  const db = v3Database();
  if (!db) {
    return NextResponse.json(
      { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    label?: unknown;
    kind?: unknown;
    currency?: unknown;
    number?: unknown;
  } | null;
  if (typeof body?.label !== "string" || !body.label.trim()) {
    return NextResponse.json({ error: "label is required", code: "bad_request" }, { status: 400 });
  }
  const kind = body.kind === "card" || body.kind === "other" ? body.kind : "bank";
  const account = await createAccount(db, v3WorkspaceId(request), {
    label: body.label,
    kind,
    currency: typeof body.currency === "string" ? body.currency : undefined,
    number: typeof body.number === "string" ? body.number : undefined,
  });
  return NextResponse.json(account, { status: 201 });
});
