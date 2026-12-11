import { ApiError } from "../api-error";

/**
 * API-04: one list contract. A list route declares its maximum page size, its default and the sort
 * keys it can actually order by. Anything outside that contract is a 400, not silently ignored, so
 * a hand-edited URL cannot reach SQL as NaN or as an unknown ORDER BY column.
 */
export interface ListQuery {
  limit: number;
  offset: number;
  sort: string;
  order: "asc" | "desc";
}

export interface ListContract {
  defaultLimit: number;
  maxLimit: number;
  allowedSort: readonly string[];
  defaultSort: string;
  defaultOrder: "asc" | "desc";
}

function wholeNumber(value: string | null, name: string, min: number, max: number): number | null {
  if (value == null || value.trim() === "") return null;
  if (!/^\d+$/.test(value.trim())) {
    throw new ApiError(`invalid_${name}`, 400, `invalid_${name}`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new ApiError(`invalid_${name}`, 400, `invalid_${name}`);
  }
  return parsed;
}

export function parseListQuery(url: string | URL, contract: ListContract): ListQuery {
  const params = new URL(url).searchParams;
  const limit =
    wholeNumber(params.get("limit"), "limit", 1, contract.maxLimit) ?? contract.defaultLimit;
  const offset = wholeNumber(params.get("offset"), "offset", 0, 1_000_000) ?? 0;

  const rawSort = params.get("sort");
  const sort = rawSort ?? contract.defaultSort;
  if (!contract.allowedSort.includes(sort)) {
    throw new ApiError("invalid_sort", 400, "invalid_sort");
  }

  const rawOrder = params.get("order");
  const order = rawOrder ?? contract.defaultOrder;
  if (order !== "asc" && order !== "desc") {
    throw new ApiError("invalid_order", 400, "invalid_order");
  }

  return { limit, offset, sort, order };
}
