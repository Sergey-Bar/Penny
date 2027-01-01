import { handle, readJson } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { CategoryError, setBudgetModesBulk as setBudgetModesBulkPg } from "@penny/db";
import { setBudgetModesBulk } from "@/server/db/queries/categories";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { v3Database } from "@/server/v3/db";

export const PUT = handle("categories/budget-modes", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  let body: unknown;
  try {
    body = await readJson(request);
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  const ids = (body as { budgetedIds?: unknown })?.budgetedIds;
  if (
    !Array.isArray(ids) ||
    !ids.every((n) => typeof n === "number" && Number.isInteger(n) && n > 0)
  ) {
    return NextResponse.json(
      { error: "budgetedIds must be an array of positive integers" },
      { status: 400 },
    );
  }

  const pg = v3Database();
  if (pg) {
    try {
      await setBudgetModesBulkPg(pg, String(workspaceId), ids as number[]);
    } catch (err) {
      if (err instanceof CategoryError) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      throw err;
    }
    return NextResponse.json({ success: true });
  }

  setBudgetModesBulk(workspaceId, ids as number[]);
  return NextResponse.json({ success: true });
});
