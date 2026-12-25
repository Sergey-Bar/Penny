import { handle } from "@/server/lib/api-error";
import { isISODate } from "@penny/core/dates";
import { safePositiveInt } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { ownerScopeFromParam } from "@/server/lib/account-owners";

import { queryTransactions, type TransactionKindFilter } from "@/server/db/queries/transactions";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { viewerHiddenRows } from "@/server/lib/account-privacy";
import { parseListQuery } from "@/server/lib/http/list";
import { TRANSACTION_SORT_FIELDS } from "@/lib/transaction-sort";

const KINDS: TransactionKindFilter[] = ["expense", "income", "transfer", "all"];

/** A query value that must be a whole number; anything else is treated as "not provided" (never trusted as SQL). */
function intParam(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : undefined;
}

export const GET = handle("transactions", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const { searchParams } = new URL(request.url);
  const list = parseListQuery(request.url, {
    defaultLimit: 50,
    maxLimit: 200,
    allowedSort: TRANSACTION_SORT_FIELDS,
    defaultSort: "date",
    defaultOrder: "desc",
  });

  const from = searchParams.get("from") ?? undefined;
  const to = searchParams.get("to") ?? undefined;
  if ((from !== undefined && !isISODate(from)) || (to !== undefined && !isISODate(to))) {
    return NextResponse.json({ error: "from and to must be YYYY-MM-DD" }, { status: 400 });
  }

  // Support multi-id filter ("?categoryIds=1&categoryIds=2") for parent
  // category drilldowns (parent expands to its children client-side).
  const categoryIds = searchParams
    .getAll("categoryIds")
    .map((v) => safePositiveInt(v))
    .filter((n): n is number => n !== null);

  const credentialIds = searchParams
    .getAll("credentialIds")
    .map((v) => safePositiveInt(v))
    .filter((n): n is number => n !== null);

  const result = queryTransactions(workspaceId, {
    from,
    to,
    search: searchParams.get("search") ?? undefined,
    category: searchParams.has("category") ? intParam(searchParams.get("category")) : undefined,
    categoryIds: categoryIds.length > 0 ? categoryIds : undefined,
    sort: list.sort,
    order: list.order,
    limit: list.limit,
    offset: list.offset,
    kind: KINDS.find((kind) => kind === searchParams.get("kind")),
    provider: searchParams.get("provider") ?? undefined,
    credentialIds: credentialIds.length > 0 ? credentialIds : undefined,
    needsReview: searchParams.get("needsReview") === "1",
    tag: searchParams.get("tag") ?? undefined,
    owner: ownerScopeFromParam(workspaceId, searchParams.get("owner")),
    hiddenOnly: searchParams.get("hidden") === "1",
    accountNumber: searchParams.get("account")?.slice(0, 40) || undefined,
    excludeAccountNumbers: viewerHiddenRows(request, workspaceId),
    withDayTotals: true,
  });

  return NextResponse.json(result);
});
