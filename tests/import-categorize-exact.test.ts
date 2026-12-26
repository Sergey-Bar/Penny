import { describe, expect, it } from "vitest";
import { categorizeRow, type CategorizeRowInput } from "@/lib/import/categorize";
import type { ImportCategory } from "@/lib/import/types";

const categories: ImportCategory[] = [
  { id: 1, name: "אוכל", kind: "expense", key: "groceries" },
  { id: 2, name: "מסעדות", kind: "expense", key: "restaurants" },
  { id: 3, name: "עמלות בנק", kind: "expense", key: "bank_fees" },
  { id: 4, name: "משכורת", kind: "income", key: "salary" },
  { id: 6, name: "קטגוריה שלי", kind: "expense", key: null },
  { id: 7, name: "ביטוח", kind: "expense", key: "insurance" },
];

const input = (overrides: Partial<CategorizeRowInput> = {}): CategorizeRowInput => ({
  description: "שופרסל דיל",
  kind: "expense",
  refund: false,
  ...overrides,
});

const exact = (
  categoryId: number | null,
  source: string,
  confidence: number,
  reasons: { code: string; detail?: string }[],
  alternatives: { categoryId: number; name: string }[] = [],
) => ({ categoryId, source, confidence, alternatives, reasons });

describe("categorizeRow exact decisions", () => {
  it("never categorizes a transfer", () => {
    expect(categorizeRow(input({ kind: "transfer" }), { categories })).toEqual(
      exact(null, "none", 0, []),
    );
  });

  it("uses the user's category with full confidence", () => {
    expect(categorizeRow(input({ categoryId: 6 }), { categories })).toEqual(
      exact(6, "user", 1, []),
    );
  });

  it("rejects a user category of the wrong kind", () => {
    expect(categorizeRow(input({ categoryId: 4 }), { categories })).toEqual(
      exact(null, "none", 0, [{ code: "categoryKindMismatch", detail: "משכורת" }]),
    );
  });

  it("uses a rule with its confidence and reason", () => {
    expect(categorizeRow(input({ ruleCategoryId: 2 }), { categories })).toEqual(
      exact(2, "rule", 0.97, [{ code: "ruleApplied" }]),
    );
    expect(categorizeRow(input({ ruleCategoryId: 4 }), { categories })).toEqual(
      exact(null, "none", 0, [{ code: "categoryKindMismatch", detail: "משכורת" }]),
    );
  });

  it("matches a file category name after trimming and lowercasing", () => {
    expect(categorizeRow(input({ requestedCategoryName: "  מסעדות  " }), { categories })).toEqual(
      exact(2, "file", 0.85, []),
    );
    expect(
      categorizeRow(input({ requestedCategoryName: "  עמלות   בנק " }), { categories }),
    ).toEqual(exact(3, "file", 0.85, []));
    expect(
      categorizeRow(input({ description: "העברה", requestedCategoryName: "משכורת" }), {
        categories,
      }),
    ).toEqual(exact(null, "none", 0, [{ code: "categoryKindMismatch", detail: "משכורת" }]));
    expect(
      categorizeRow(input({ description: "העברה", requestedCategoryName: "לא קיים" }), {
        categories,
      }),
    ).toEqual(exact(null, "none", 0, [{ code: "categoryUnknown", detail: "לא קיים" }]));
  });

  it("uses a mapped file category or reports the mismatch", () => {
    expect(
      categorizeRow(input({ fileCategory: { id: 7, kind: "expense" } }), { categories }),
    ).toEqual(exact(7, "file", 0.85, [{ code: "fileCategoryApplied" }]));
    expect(
      categorizeRow(input({ description: "העברה", fileCategory: { id: 4, kind: "income" } }), {
        categories,
      }),
    ).toEqual(exact(null, "none", 0, [{ code: "categoryKindMismatch" }]));
  });

  it("leaves a generic description uncategorized", () => {
    expect(categorizeRow(input({ description: "העברה" }), { categories })).toEqual(
      exact(null, "none", 0, []),
    );
  });

  it("uses merchant memory, and falls through on a wrong kind", () => {
    expect(
      categorizeRow(input({ memory: { categoryId: 2, kind: "expense" } }), { categories }),
    ).toEqual(exact(2, "memory", 0.9, [{ code: "merchantMemoryApplied" }]));
    expect(
      categorizeRow(input({ memory: { categoryId: 4, kind: "income" } }), { categories }),
    ).toEqual(exact(1, "dictionary", 0.8, [{ code: "dictionaryApplied", detail: "groceries" }]));
  });

  it("uses the dictionary key and its stable-name fallback", () => {
    expect(categorizeRow(input(), { categories })).toEqual(
      exact(1, "dictionary", 0.8, [{ code: "dictionaryApplied", detail: "groceries" }]),
    );
    expect(
      categorizeRow(input(), {
        categories: [{ id: 9, name: "Groceries", kind: "expense", key: null }],
      }),
    ).toEqual(exact(9, "dictionary", 0.8, [{ code: "dictionaryApplied", detail: "groceries" }]));
  });

  it("uses a pattern as the last deterministic guess", () => {
    expect(categorizeRow(input({ description: "הראל ביטוח" }), { categories })).toEqual(
      exact(7, "pattern", 0.7, []),
    );
  });

  it("uses AI only when no deterministic source matched", () => {
    expect(
      categorizeRow(input({ description: "חנות לא מוכרת", aiCategoryId: 2 }), { categories }),
    ).toEqual(exact(2, "ai", 0.6, [{ code: "aiSuggested" }]));
    expect(
      categorizeRow(input({ description: "חנות לא מוכרת", aiCategoryId: 4 }), { categories }),
    ).toEqual(exact(null, "none", 0, []));
  });

  it("never gives a refund an income category", () => {
    expect(
      categorizeRow(
        input({ description: "העברה", refund: true, requestedCategoryName: "משכורת" }),
        { categories },
      ),
    ).toEqual(exact(null, "none", 0, [{ code: "categoryKindMismatch", detail: "משכורת" }]));
  });
});
