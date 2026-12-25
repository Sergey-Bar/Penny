import { handle } from "@/server/lib/api-error";
import { positiveIdString } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { deleteRule } from "@/server/db/queries/rules";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";

export const DELETE = handle(
  "rules/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const n = positiveIdString(id);
    if (n == null) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    deleteRule(getWorkspaceIdFromRequest(request), n);
    return new NextResponse(null, { status: 204 });
  },
);
