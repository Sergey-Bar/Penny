import { handle } from "@/server/lib/api-error";
import { isISODate } from "@penny/core/dates";
import { safePositiveInt } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { ownerScopeFromParam } from "@/server/lib/account-owners";

import { queryTransactions as queryTransactionsV3, type LegacyTransactionParams } from "@penny/db";
import {
  queryTransactions as queryTransactionsLegacy,
  type TransactionKindFilter,
} from "@/server/db/queries/transactions";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { viewerHiddenRows } from "@/server/lib/account-privacy";
import { parseListQuery } from "@/server/lib/http/list";
import { TRANSACTION_SORT_FIELDS } from "@/lib/transaction-sort";
import { v3Database } from "@/server/v3/db";

const KINDS: TransactionKindFilter[] = ["expense", "income", "transfer", "all"];

/** Zero = uncategorized, positive = a category id. Only canonical decimal values are accepted. */
function categoryParam(raw: string): number | null {
  const value = raw.trim();
  if (!/^(?:0|[1-9]\d*)$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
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
  const categoryRaw = searchParams.get("category");
  let category: number | undefined;
  if (categoryRaw !== null) {
    const parsed = categoryParam(categoryRaw);
    if (parsed === null) {
      return NextResponse.json(
        { error: "category must be a non-negative integer" },
        { status: 400 },
      );
    }
    category = parsed;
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

  const excludeAccountNumbers = await viewerHiddenRows(request, workspaceId);
  const params: LegacyTransactionParams = {
    from,
    to,
    search: searchParams.get("search") ?? undefined,
    category,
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
    excludeAccountNumbers,
    withDayTotals: true,
  };
  const client = v3Database();
  const result = client
    ? await queryTransactionsV3(client, String(workspaceId), params)
    : queryTransactionsLegacy(workspaceId, params);

  return NextResponse.json(result);
});
