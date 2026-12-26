import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { applySplit, previewSplit } from "@/server/household/split";

export const dynamic = "force-dynamic";

const numericList = (value: unknown): number[] =>
  Array.isArray(value)
    ? value
        .map((entry) => {
          if (typeof entry === "number") return entry;
          if (typeof entry === "string" && /^\d+$/.test(entry.trim())) return Number(entry.trim());
          return Number.NaN;
        })
        .filter((entry) => Number.isSafeInteger(entry) && entry > 0)
    : [];

/**
 * POST /api/workspaces/split — preview or apply a separation split. Admin only. A preview writes
 * nothing; an apply creates the new workspace, moves the selected rows and revokes the other
 * members in one transaction, with an audit row on each side.
 */
export const POST = handle("workspaces/split", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as {
    preview?: unknown;
    accountIds?: unknown;
    assetIds?: unknown;
    goalIds?: unknown;
    name?: unknown;
  } | null;
  const selection = {
    accountIds: numericList(body?.accountIds),
    assetIds: numericList(body?.assetIds),
    goalIds: numericList(body?.goalIds),
  };
  if (body?.preview === true) {
    return NextResponse.json({ preview: await previewSplit(workspaceId, selection) });
  }
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 60) : "";
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });
  if (
    selection.accountIds.length +
      (selection.assetIds ?? []).length +
      (selection.goalIds ?? []).length ===
    0
  ) {
    return NextResponse.json({ error: "select at least one item" }, { status: 400 });
  }
  const result = await applySplit(workspaceId, selection, name, "owner");
  return NextResponse.json(result, { status: 201 });
});
