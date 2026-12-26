import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/server/lib/api-error";
import { IMPORT_LIMITS, type NormalizedRow } from "@/lib/import/types";
import { validateNormalizedRow } from "@/lib/import/validate";

const access = vi.hoisted(() => ({
  enabled: false,
  user: null as { id: string } | null,
  role: null as "editor" | "viewer" | null,
}));

vi.mock("@/server/lib/auth-headers", () => ({
  requestAccessEnabled: () => access.enabled,
}));
vi.mock("@/server/lib/user-access", () => ({
  currentUser: () => access.user,
  membership: () => access.role,
}));

import {
  assertBodySize,
  coerceNormalizedRows,
  readBody,
  readBoundedBytes,
  readBoundedFormData,
  readBoundedJson,
  requireImportEditor,
} from "@/server/lib/import/request";

const failure = async (fn: () => unknown) => {
  try {
    await fn();
  } catch (error) {
    return error as ApiError;
  }
  throw new Error("expected the call to throw");
};

const base = (overrides: Record<string, unknown> = {}) => ({
  rowIndex: 1,
  date: "2024-03-05",
  description: "Coffee",
  amount: 50,
  kind: "expense",
  accountId: 1,
  ...overrides,
});

describe("request body bounds", () => {
  it("ignores a missing content-length and accepts a body under the cap", async () => {
    const empty = new Request("http://127.0.0.1/x", { method: "GET" });
    expect(() => assertBodySize(empty)).not.toThrow();
    expect(Array.from(await readBoundedBytes(empty))).toEqual([]);

    const request = new Request("http://127.0.0.1/x", {
      method: "POST",
      body: "abc",
      headers: { "content-length": "3" },
    });
    expect(new TextDecoder().decode(await readBoundedBytes(request, 10))).toBe("abc");
  });

  it("rejects a declared body over the cap before reading it", async () => {
    const request = new Request("http://127.0.0.1/x", {
      method: "POST",
      headers: { "content-length": "100" },
    });
    const error = await failure(() => assertBodySize(request, 10));
    expect(error.status).toBe(413);
    expect(error.code).toBe("tooLarge");
  });

  it("stops a chunked body that crosses the cap", async () => {
    const request = new Request("http://127.0.0.1/x", {
      method: "POST",
      body: new Uint8Array(32),
    });
    request.headers.delete("content-length");
    const error = await failure(() => readBoundedBytes(request, 16));
    expect(error.status).toBe(413);
    expect(error.code).toBe("tooLarge");
  });

  it("rejects malformed JSON and a non-object JSON body", async () => {
    const bad = new Request("http://127.0.0.1/x", { method: "POST", body: "{" });
    expect((await failure(() => readBoundedJson(bad))).code).toBe("bad_json");

    for (const body of ["null", "[]", '"text"']) {
      const request = new Request("http://127.0.0.1/x", { method: "POST", body });
      const error = await failure(() => readBody(request));
      expect(error.status).toBe(400);
      expect(error.code).toBe("bad_json");
    }

    const ok = new Request("http://127.0.0.1/x", { method: "POST", body: '{"a":1}' });
    expect(await readBody<{ a: number }>(ok)).toEqual({ a: 1 });
  });

  it("reports invalid multipart bytes as a bad request", async () => {
    const request = new Request("http://127.0.0.1/x", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "not multipart",
    });
    const error = await failure(() => readBoundedFormData(request));
    expect(error.status).toBe(400);
    expect(error.code).toBe("bad_json");
  });

  it("allows import only for an editor when access control is on", async () => {
    const request = new Request("http://127.0.0.1/x");
    access.enabled = false;
    expect(() => requireImportEditor(request, 1)).not.toThrow();

    access.enabled = true;
    access.user = null;
    expect(
      (() => {
        try {
          requireImportEditor(request, 1);
        } catch (error) {
          return error as ApiError;
        }
      })()?.code,
    ).toBe("forbidden");

    access.user = { id: "u1" };
    access.role = "viewer";
    let error: ApiError | undefined;
    try {
      requireImportEditor(request, 1);
    } catch (caught) {
      error = caught as ApiError;
    }
    expect(error?.status).toBe(403);

    access.role = "editor";
    expect(() => requireImportEditor(request, 1)).not.toThrow();
    access.enabled = false;
    access.user = null;
    access.role = null;
  });
});

describe("normalized row coercion branches", () => {
  it("rejects a non-array/empty body and an oversized row list", () => {
    expect(() => coerceNormalizedRows(null)).toThrow(ApiError);
    expect(() => coerceNormalizedRows({})).toThrow(ApiError);
    expect(() => coerceNormalizedRows([])).toThrow(ApiError);
    const tooMany = Array.from({ length: IMPORT_LIMITS.maxRows + 1 }, () => base());
    expect(
      (() => {
        try {
          coerceNormalizedRows(tooMany);
        } catch (error) {
          return error as ApiError;
        }
      })()?.code,
    ).toBe("tooManyRows");
  });

  it("keeps an over-limit tag list so validation reports it", () => {
    const tags = Array.from({ length: IMPORT_LIMITS.maxTags + 1 }, (_, index) => `tag${index}`);
    const [row] = coerceNormalizedRows([base({ tags })]);
    expect(row.tags).toHaveLength(IMPORT_LIMITS.maxTags + 1);
    expect(validateNormalizedRow(row).map((reason) => reason.code)).toContain("tagsInvalid");
  });

  it("rejects malformed row objects at each field", () => {
    const cases: [unknown, string][] = [
      [null, "bad_json"],
      [{ ...base(), date: 1 }, "bad_json"],
      [{ ...base(), description: null }, "bad_json"],
      [{ ...base(), amount: "50" }, "bad_json"],
      [{ ...base(), amount: Number.POSITIVE_INFINITY }, "bad_json"],
      [{ ...base(), kind: "refund" }, "bad_json"],
      [{ ...base(), accountId: "1" }, "accountMissing"],
      [{ ...base(), accountId: 1.5 }, "accountMissing"],
      [{ ...base(), accountId: 0 }, "accountMissing"],
      [{ ...base(), signedAmount: Number.NaN }, "bad_json"],
    ];
    for (const [item, code] of cases) {
      const error = (() => {
        try {
          coerceNormalizedRows([item]);
        } catch (caught) {
          return caught as ApiError;
        }
      })();
      expect(error?.code).toBe(code);
    }
  });

  it("enforces the destination account and unique row indexes", () => {
    expect(() => coerceNormalizedRows([base()], { accountId: 1 })).not.toThrow();
    expect(
      (() => {
        try {
          coerceNormalizedRows([base()], { accountId: 2 });
        } catch (error) {
          return error as ApiError;
        }
      })()?.code,
    ).toBe("accountMismatch");
    expect(
      (() => {
        try {
          coerceNormalizedRows([base({ rowIndex: 5 }), base({ rowIndex: 5 })]);
        } catch (error) {
          return error as ApiError;
        }
      })()?.code,
    ).toBe("duplicateRowIndex");
    expect(
      (() => {
        try {
          coerceNormalizedRows([base({ signedAmount: 50 })]);
        } catch (error) {
          return error as ApiError;
        }
      })()?.code,
    ).toBe("bad_json");
  });

  it("computes a signed amount for every kind/refund combination", () => {
    expect(coerceNormalizedRows([base({ kind: "expense", refund: false })])[0].signedAmount).toBe(
      -50,
    );
    expect(coerceNormalizedRows([base({ kind: "expense", refund: true })])[0].signedAmount).toBe(
      50,
    );
    expect(coerceNormalizedRows([base({ kind: "income" })])[0].signedAmount).toBe(50);
    expect(
      coerceNormalizedRows([base({ kind: "transfer", signedAmount: -50 })])[0].signedAmount,
    ).toBe(-50);
    expect(
      coerceNormalizedRows([base({ kind: "expense", refund: true, signedAmount: 50 })])[0]
        .signedAmount,
    ).toBe(50);
  });

  it("fills defaults and filters optional fields", () => {
    const [row] = coerceNormalizedRows([
      {
        ...base({
          rowIndex: undefined,
          processedDate: undefined,
          categoryId: 7,
          categorySource: undefined,
          tags: ["a", 2, "b"],
          owner: "u1",
          businessSharePct: 25,
          memo: "note",
          originalAmount: 40,
          originalCurrency: "USD",
          installmentNumber: 2,
          installmentTotal: 6,
          identifier: "id-1",
          balance: 900,
          kindSource: undefined,
          confidence: 0.4,
          reasons: [null, 5, { code: 1 }, { code: "ruleApplied" }],
        }),
        signedAmount: -50,
      },
    ]);
    expect(row).toMatchObject({
      rowIndex: 1,
      processedDate: "2024-03-05",
      categoryId: 7,
      categorySource: "none",
      tags: ["a", "b"],
      owner: "u1",
      businessSharePct: 25,
      memo: "note",
      originalAmount: 40,
      originalCurrency: "USD",
      installmentNumber: 2,
      installmentTotal: 6,
      identifier: "id-1",
      balance: 900,
      kindSource: "default",
      confidence: 0.4,
    });
    expect(row.reasons).toEqual([{ code: "ruleApplied" }]);
    expect(row.amount).toBe(50);
  });

  it("keeps explicit row optional values and uses fallbacks for missing ones", () => {
    const [row] = coerceNormalizedRows([
      {
        ...base({ rowIndex: 2, accountId: 1 }),
        processedDate: "2024-03-06",
        categoryId: "x",
        categorySource: "user",
        tags: "not-an-array",
        owner: 3,
        businessSharePct: "10",
        memo: 4,
        originalAmount: "4",
        originalCurrency: 5,
        installmentNumber: "2",
        installmentTotal: "6",
        identifier: 7,
        balance: "9",
        kindSource: "sign",
        confidence: "0.5",
        reasons: "none",
      },
    ]);
    expect(row).toMatchObject({
      processedDate: "2024-03-06",
      categoryId: null,
      categorySource: "user",
      tags: [],
      owner: null,
      businessSharePct: 0,
      memo: null,
      originalAmount: null,
      originalCurrency: null,
      installmentNumber: null,
      installmentTotal: null,
      identifier: null,
      balance: null,
      kindSource: "sign",
      confidence: 0,
      reasons: [],
    });
  });

  it("rejects unsafe account ids", () => {
    expect(() => coerceNormalizedRows([base({ accountId: 1e20 })])).toThrow(/account is required/);
    expect(() => coerceNormalizedRows([base({ accountId: 1.5 })])).toThrow(/account is required/);
  });

  it("replaces zero, negative and fractional row indexes with the sequence", () => {
    const rows = coerceNormalizedRows([
      base({ rowIndex: 0 }),
      base({ rowIndex: -2 }),
      base({ rowIndex: 1.5 }),
    ]);
    expect(rows.map((row) => row.rowIndex)).toEqual([1, 2, 3]);
  });

  it("falls back to the transaction date for an impossible processed date", () => {
    const [row] = coerceNormalizedRows([
      { ...base({ date: "2024-03-05" }), processedDate: "2024-02-30" },
    ]);
    expect(row.processedDate).toBe("2024-03-05");
    const [share] = coerceNormalizedRows([{ ...base(), businessSharePct: Number.NaN }]);
    expect(share.businessSharePct).toBe(0);
  });

  it("drops non-finite optional amounts and invalid installment numbers", () => {
    const [row] = coerceNormalizedRows([
      {
        ...base(),
        originalAmount: Number.NaN,
        balance: Number.POSITIVE_INFINITY,
        installmentNumber: 0,
        installmentTotal: 1.5,
      },
    ]);
    expect(row.originalAmount).toBeNull();
    expect(row.balance).toBeNull();
    expect(row.installmentNumber).toBeNull();
    expect(row.installmentTotal).toBeNull();
  });

  it("rejects unknown kinds", () => {
    expect(() => coerceNormalizedRows([{ ...base(), kind: "weird", signedAmount: -50 }])).toThrow(
      /invalid kind/,
    );
    const [row] = coerceNormalizedRows([{ ...base(), kindSource: "evil", categorySource: "evil" }]);
    expect(row.kindSource).toBe("default");
    expect(row.categorySource).toBe("none");
  });

  it("clamps confidence and rejects invalid category ids", () => {
    const [high] = coerceNormalizedRows([
      { ...base(), categoryId: -1, confidence: Number.POSITIVE_INFINITY },
    ]);
    expect(high.categoryId).toBeNull();
    expect(high.confidence).toBe(0);
    const [low] = coerceNormalizedRows([{ ...base(), categoryId: 1.5, confidence: -2 }]);
    expect(low.categoryId).toBeNull();
    expect(low.confidence).toBe(0);
    const [missing] = coerceNormalizedRows([{ ...base(), confidence: Number.NaN }]);
    expect(missing.confidence).toBe(0);
  });

  it("maps a row directly onto a NormalizedRow shape", () => {
    const [row] = coerceNormalizedRows([base()]);
    const typed: NormalizedRow = row;
    expect(typed.kind).toBe("expense");
  });
});
