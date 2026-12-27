import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { listImportCategoryNamesByIds, lookupMerchantCategoriesBulk } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { MAX_SHEET_ROWS } from "@/lib/sheet-import";

/**
 * Suggests a category per row from merchant memory (what the user chose for this merchant before).
 * Never writes anything: the card shows the suggestion as a chip the user accepts.
 */
export const POST = handle("import/sheet/suggest", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const client = requireV3Database();
  const workspace = String(workspaceId);
  const body = ((await request.json().catch(() => null)) ?? {}) as { rows?: unknown };
  if (!Array.isArray(body.rows) || body.rows.length === 0)
    return NextResponse.json({ suggestions: [] });
  if (body.rows.length > MAX_SHEET_ROWS)
    return NextResponse.json({ error: "too many rows" }, { status: 400 });

  const rows = body.rows as { description?: unknown; kind?: unknown }[];
  const descriptions = rows
    .map((r) => (typeof r?.description === "string" ? r.description : ""))
    .filter(Boolean);
  const found = await lookupMerchantCategoriesBulk(client, workspace, descriptions);
  const names = await listImportCategoryNamesByIds(client, workspace, [
    ...new Set([...found.values()].map((m) => m.categoryId)),
  ]);

  const suggestions = rows.flatMap((r, index) => {
    const description = typeof r?.description === "string" ? r.description : "";
    const kind = r?.kind === "income" ? "income" : "expense";
    const match = found.get(description);
    if (!match || match.kind !== kind) return [];
    const name = names.get(match.categoryId);
    return name ? [{ index, categoryId: match.categoryId, name, kind }] : [];
  });
  return NextResponse.json({ suggestions });
});
