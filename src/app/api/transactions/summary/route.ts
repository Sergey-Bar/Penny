import { getTransactionsSummary } from "@penny/db";
import { handle } from "@/server/lib/api-error";
import { isISODate } from "@penny/core/dates";
import { NextResponse } from "next/server";
import { safePositiveInt } from "@/server/lib/api-input";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";

export const GET = handle("transactions/summary", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = String(getWorkspaceIdFromRequest(request));
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (!from || !to) {
    return NextResponse.json({ error: "from and to are required" }, { status: 400 });
  }
  if (!isISODate(from) || !isISODate(to)) {
    return NextResponse.json({ error: "from and to must be YYYY-MM-DD" }, { status: 400 });
  }

  const credentialIds = searchParams
    .getAll("credentialIds")
    .map((v) => safePositiveInt(v))
    .filter((n): n is number => n !== null);

  return NextResponse.json(
    await getTransactionsSummary(client, workspaceId, from, to, {
      credentialIds: credentialIds.length > 0 ? credentialIds : undefined,
    }),
  );
});
