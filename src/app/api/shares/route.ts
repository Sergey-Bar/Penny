import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { listShares, settlePerson } from "@/server/db/queries/expense-shares";
import { listSharesPg, settlePersonPg } from "@/server/db/queries/transactions/expense-shares-pg";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export const GET = handle("shares", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const client = v3Database();
  return NextResponse.json({
    shares: client ? await listSharesPg(client, workspaceId) : listShares(workspaceId),
  });
});

/** Body: { settlePerson }: marks all of that person's open shares as paid back. */
export const POST = handle("shares", async (request: Request) => {
  const body = (await request.json().catch(() => null)) as { settlePerson?: unknown } | null;
  const person = typeof body?.settlePerson === "string" ? body.settlePerson.trim() : "";
  if (!person) return NextResponse.json({ error: "settlePerson is required" }, { status: 400 });
  const workspaceId = getWorkspaceIdFromRequest(request);
  const client = v3Database();
  return NextResponse.json({
    settled: client
      ? await settlePersonPg(client, workspaceId, person)
      : settlePerson(workspaceId, person),
  });
});
