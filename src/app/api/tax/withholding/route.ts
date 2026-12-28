import { NextResponse } from "next/server";
import { handle, domainMessage } from "@/server/lib/api-error";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import {
  clearWithholdingRecords,
  listWithholdingGaps,
  listWithholdingRecords,
  saveWithholdingRecords,
} from "@/server/tax/withholding";

export const dynamic = "force-dynamic";

export const GET = handle("tax/withholding", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json({
    records: listWithholdingRecords(workspaceId),
    rows: listWithholdingGaps(workspaceId),
  });
});

export const PUT = handle("tax/withholding", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as { records?: unknown } | null;
  try {
    const records = await saveWithholdingRecords(workspaceId, body?.records);
    return NextResponse.json({ records, rows: listWithholdingGaps(workspaceId) });
  } catch (error) {
    return NextResponse.json({ error: domainMessage(error) ?? "Invalid records" }, { status: 400 });
  }
});

export const DELETE = handle("tax/withholding", async (request: Request) => {
  await clearWithholdingRecords(getWorkspaceIdFromRequest(request));
  return NextResponse.json({ ok: true });
});
