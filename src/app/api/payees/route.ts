import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { safePositiveInt } from "@/server/lib/api-input";
import { requireV3Database } from "@/server/v3/db";
import {
  addPayeeAlias,
  assignPayee,
  backfillPayees,
  createPayee,
  listPayees,
  mergePayees,
  payeeReport,
  previewPayeeMerge,
} from "@/server/db/queries/payees";

export const dynamic = "force-dynamic";

export const GET = handle("payees", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const client = requireV3Database();
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  return NextResponse.json({
    payees: await listPayees(workspaceId, client),
    ...(from && to ? { report: await payeeReport(workspaceId, from, to, client) } : {}),
  });
});

export const POST = handle("payees", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const client = requireV3Database();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const action = body.action;
  const id = safePositiveInt(body?.id);
  if (action === "backfill") return NextResponse.json(await backfillPayees(workspaceId, client));
  if (action === "create" && typeof body?.name === "string") {
    const payee = await createPayee(
      workspaceId,
      body.name,
      {
        defaultCategoryId: safePositiveInt(body.defaultCategoryId),
      },
      client,
    );
    return NextResponse.json({ payee });
  }
  if (action === "alias" && id != null && typeof body?.pattern === "string") {
    return NextResponse.json({
      added: await addPayeeAlias(
        workspaceId,
        id,
        body.pattern,
        String(body.sourceKey ?? "") || null,
        client,
      ),
    });
  }
  if (action === "assign" && safePositiveInt(body?.transactionId) != null) {
    const payeeId = body.payeeId == null ? null : safePositiveInt(body.payeeId);
    if (body.payeeId != null && payeeId == null)
      return NextResponse.json({ error: "bad payeeId" }, { status: 400 });
    return NextResponse.json({
      assigned: await assignPayee(
        workspaceId,
        safePositiveInt(body.transactionId)!,
        payeeId,
        client,
      ),
    });
  }
  if (action === "merge-preview" && id != null) {
    const targetId = safePositiveInt(body?.targetId);
    if (targetId == null) return NextResponse.json({ error: "bad targetId" }, { status: 400 });
    const preview = await previewPayeeMerge(workspaceId, id, targetId, client);
    return preview
      ? NextResponse.json({ preview })
      : NextResponse.json({ error: "payee not found" }, { status: 404 });
  }
  if (action === "merge" && id != null) {
    const targetId = safePositiveInt(body?.targetId);
    if (targetId == null) return NextResponse.json({ error: "bad targetId" }, { status: 400 });
    const merged = await mergePayees(workspaceId, id, targetId, client);
    return merged
      ? NextResponse.json(merged)
      : NextResponse.json({ error: "payee not found" }, { status: 404 });
  }
  return NextResponse.json({ error: "unknown action" }, { status: 400 });
});
