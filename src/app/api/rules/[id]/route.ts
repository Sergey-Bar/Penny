import { deleteRule, updateRule } from "@penny/db";
import { ApiError, handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { parseRuleBody } from "@/server/rules/parse";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";
import { isNamedDomainError } from "@/server/v3/http/errors";

export const dynamic = "force-dynamic";

export const PATCH = handle(
  "rules/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const client = requireV3Database();
    const workspaceId = String(getWorkspaceIdFromRequest(request));
    const { id } = await params;
    const n = Number(id);
    if (!Number.isInteger(n) || n < 1) {
      throw new ApiError("Invalid id", 400, "bad_request");
    }
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const rule = parseRuleBody(body);
    if (!rule) throw new ApiError("Invalid rule", 400, "bad_request");
    try {
      const updated = await updateRule(client, workspaceId, n, rule);
      if (!updated) return NextResponse.json({ error: "not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    } catch (error) {
      if (isNamedDomainError(error, "RuleError"))
        throw new ApiError(error.message, 400, error.code);
      throw error;
    }
  },
);

export const DELETE = handle(
  "rules/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const client = requireV3Database();
    const workspaceId = String(getWorkspaceIdFromRequest(request));
    const { id } = await params;
    const n = Number(id);
    if (!Number.isInteger(n) || n < 1) {
      throw new ApiError("Invalid id", 400, "bad_request");
    }
    try {
      await deleteRule(client, workspaceId, n);
    } catch (error) {
      if (isNamedDomainError(error, "RuleError"))
        throw new ApiError(error.message, 400, error.code);
      throw error;
    }
    return new NextResponse(null, { status: 204 });
  },
);
