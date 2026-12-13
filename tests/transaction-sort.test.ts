import { describe, expect, it } from "vitest";
import {
  TRANSACTION_SORT_FIELDS,
  TRANSACTION_SORT_SQL,
  isTransactionSortField,
  nextSortState,
} from "@/lib/transaction-sort";

describe("transaction sort state", () => {
  it("toggles the same field and picks a sensible default for a new one", () => {
    expect(nextSortState("date", "desc", "date")).toEqual({ field: "date", order: "asc" });
    expect(nextSortState("date", "asc", "date")).toEqual({ field: "date", order: "desc" });
    expect(nextSortState("date", "desc", "description")).toEqual({
      field: "description",
      order: "asc",
    });
    expect(nextSortState("description", "asc", "category_name")).toEqual({
      field: "category_name",
      order: "asc",
    });
    expect(nextSortState("description", "asc", "account")).toEqual({
      field: "account",
      order: "asc",
    });
    expect(nextSortState("description", "asc", "charged_amount")).toEqual({
      field: "charged_amount",
      order: "desc",
    });
  });

  it("validates a field and exposes the SQL expressions", () => {
    expect(isTransactionSortField("date")).toBe(true);
    expect(isTransactionSortField("charged_amount")).toBe(true);
    expect(isTransactionSortField("nope")).toBe(false);
    expect(isTransactionSortField(null)).toBe(false);
    expect(isTransactionSortField(undefined)).toBe(false);
    expect(TRANSACTION_SORT_FIELDS).toHaveLength(5);
    expect(Object.keys(TRANSACTION_SORT_SQL).sort()).toEqual([...TRANSACTION_SORT_FIELDS].sort());
  });
});
