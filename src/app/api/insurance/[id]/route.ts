import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { deleteInsurancePolicy, upsertInsurancePolicy } from "@/server/db/queries/insurance";
import { parsePolicyInput } from "@/server/lib/insurance-input";
import { safePositiveInt } from "@/server/lib/api-input";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

/** Body: the policy fields. Replaces them (the page sends the whole policy). */
export const PATCH = handle(
  "insurance/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const numericId = safePositiveInt(id);
    if (numericId == null) return bad("invalid id");
    const body = await request.json().catch(() => null);
    const parsed = parsePolicyInput({ ...(body as Record<string, unknown> | null), id: numericId });
    if (typeof parsed === "string") return bad(parsed);
    const saved = upsertInsurancePolicy(workspaceId, parsed);
    return saved == null
      ? NextResponse.json({ error: "not found" }, { status: 404 })
      : NextResponse.json({ success: true, id: saved });
  },
);

export const DELETE = handle(
  "insurance/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const numericId = safePositiveInt(id);
    if (numericId == null) return bad("invalid id");
    return deleteInsurancePolicy(workspaceId, numericId)
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "not found" }, { status: 404 });
  },
);
