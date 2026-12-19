import { NextResponse } from "next/server";
import {
  addPayeeAlias,
  assignPayee,
  backfillPayees,
  createPayee,
  listPayees,
  mergePayees,
  payeeReport,
  previewPayeeMerge,
  PayeeError,
  type Payee,
} from "@penny/db";
import { defineLegacyRoute } from "@/server/v3/http/define-route";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

export const dynamic = "force-dynamic";

const noDatabase = () =>
  NextResponse.json(
    { error: "PostgreSQL is not configured", code: "postgres_not_configured" },
    { status: 503 },
  );

const bad = (error: string) => NextResponse.json({ error, code: "bad_request" }, { status: 400 });

const failure = (error: PayeeError) =>
  NextResponse.json(
    { error: error.message, code: error.code },
    { status: error.code === "not-found" ? 404 : 400 },
  );

export const GET = defineLegacyRoute("v3/payees", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const workspaceId = v3WorkspaceId(request);
  return NextResponse.json({
    payees: await listPayees(db, workspaceId),
    ...(from && to ? { report: await payeeReport(db, workspaceId, from, to) } : {}),
  });
});

/** Body: { action: backfill|create|alias|assign|merge-preview|merge, ... }. */
export const POST = defineLegacyRoute("v3/payees", async (request: Request) => {
  const db = v3Database();
  if (!db) return noDatabase();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("bad request");
  const workspaceId = v3WorkspaceId(request);
  const action = body.action;
  const id = Number(body.id);
  try {
    if (action === "backfill") return NextResponse.json(await backfillPayees(db, workspaceId));
    if (action === "create" && typeof body.name === "string") {
      const payee: Payee = await createPayee(db, workspaceId, body.name, {
        defaultCategoryId: Number.isSafeInteger(body.defaultCategoryId)
          ? Number(body.defaultCategoryId)
          : null,
      });
      return NextResponse.json({ payee });
    }
    if (action === "alias" && Number.isSafeInteger(id) && typeof body.pattern === "string") {
      return NextResponse.json({
        added: await addPayeeAlias(
          db,
          workspaceId,
          id,
          body.pattern,
          typeof body.sourceKey === "string" ? body.sourceKey : null,
        ),
      });
    }
    if (action === "assign" && Number.isSafeInteger(body.transactionId)) {
      const payeeId = body.payeeId == null ? null : Number(body.payeeId);
      if (payeeId != null && !Number.isSafeInteger(payeeId)) return bad("bad payeeId");
      return NextResponse.json({
        assigned: await assignPayee(db, workspaceId, Number(body.transactionId), payeeId),
      });
    }
    if (action === "merge-preview" && Number.isSafeInteger(id)) {
      const preview = await previewPayeeMerge(db, workspaceId, id, Number(body.targetId));
      return preview
        ? NextResponse.json({ preview })
        : NextResponse.json({ error: "payee not found", code: "not-found" }, { status: 404 });
    }
    if (action === "merge" && Number.isSafeInteger(id)) {
      const merged = await mergePayees(db, workspaceId, id, Number(body.targetId));
      return merged
        ? NextResponse.json(merged)
        : NextResponse.json({ error: "payee not found", code: "not-found" }, { status: 404 });
    }
    return bad("unknown action");
  } catch (error) {
    if (error instanceof PayeeError) return failure(error);
    throw error;
  }
});
