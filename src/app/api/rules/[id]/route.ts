import { handle, domainMessage } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { deleteRule, updateRule } from "@/server/db/queries/rules";
import { parseRuleBody } from "@/server/rules/parse";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

export const dynamic = "force-dynamic";

export const PATCH = handle(
  "rules/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const n = Number(id);
    if (!Number.isInteger(n) || n < 1)
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const rule = parseRuleBody(body);
    if (!rule) return NextResponse.json({ error: "Invalid rule" }, { status: 400 });
    try {
      const updated = updateRule(getWorkspaceIdFromRequest(request), n, rule);
      if (!updated) return NextResponse.json({ error: "not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    } catch (err) {
      const error = domainMessage(err);
      if (error == null) throw err;
      return NextResponse.json({ error }, { status: 400 });
    }
  },
);

export const DELETE = handle(
  "rules/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const n = Number(id);
    if (!Number.isInteger(n) || n < 1)
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    deleteRule(getWorkspaceIdFromRequest(request), n);
    return new NextResponse(null, { status: 204 });
  },
);
