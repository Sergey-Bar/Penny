import { describe, expect, it } from "vitest";
import { parseRuleBody } from "@/server/rules/parse";

const action = { setNote: "ok" };
const withAction = (body: Record<string, unknown>) => ({ actions: action, ...body });

describe("parseRuleBody condition parsing", () => {
  it("rejects a null body", () => {
    expect(parseRuleBody(null)).toBeNull();
  });

  it("rejects non-object, array and invalid condition shapes", () => {
    for (const condition of [null, undefined, "x", 42, true, [], () => 1]) {
      expect(parseRuleBody(withAction({ conditions: [condition] }))).toBeNull();
    }
    expect(
      parseRuleBody(withAction({ conditions: [{ field: "unknown", op: "contains", value: "x" }] })),
    ).toBeNull();
    expect(
      parseRuleBody(withAction({ conditions: [{ field: "merchant", op: "gt", value: "1" }] })),
    ).toBeNull();
    expect(
      parseRuleBody(withAction({ conditions: [{ field: "merchant", op: "in", value: ["a"] }] })),
    ).toBeNull();
  });

  it("handles empty and notEmpty conditions with missing values", () => {
    expect(
      parseRuleBody(withAction({ conditions: [{ field: "merchant", op: "empty" }] })),
    ).toMatchObject({ conditions: [{ field: "merchant", op: "empty" }] });
    expect(
      parseRuleBody(
        withAction({ conditions: [{ field: "merchant", op: "notEmpty", value: null }] }),
      ),
    ).toMatchObject({ conditions: [{ field: "merchant", op: "notEmpty" }] });
    expect(
      parseRuleBody(
        withAction({ conditions: [{ field: "merchant", op: "contains", value: null }] }),
      ),
    ).toBeNull();
    expect(
      parseRuleBody(withAction({ conditions: [{ field: "merchant", op: "contains" }] })),
    ).toBeNull();
  });

  it("validates and trims string condition values", () => {
    expect(
      parseRuleBody(
        withAction({ conditions: [{ field: "merchant", op: "contains", value: "  shop  " }] }),
      ),
    ).toMatchObject({ conditions: [{ field: "merchant", op: "contains", value: "shop" }] });
    expect(
      parseRuleBody(withAction({ conditions: [{ field: "merchant", op: "contains", value: "" }] })),
    ).toBeNull();
    expect(
      parseRuleBody(
        withAction({ conditions: [{ field: "merchant", op: "contains", value: "   " }] }),
      ),
    ).toBeNull();
    expect(
      parseRuleBody(
        withAction({
          conditions: [{ field: "merchant", op: "contains", value: "x".repeat(201) }],
        }),
      ),
    ).toBeNull();
  });

  it("accepts finite non-negative numbers and rejects bad ones", () => {
    expect(
      parseRuleBody(withAction({ conditions: [{ field: "amount", op: "gt", value: 25 }] })),
    ).toMatchObject({ conditions: [{ field: "amount", op: "gt", value: 25 }] });
    expect(
      parseRuleBody(withAction({ conditions: [{ field: "amount", op: "gt", value: 0 }] })),
    ).toMatchObject({ conditions: [{ field: "amount", op: "gt", value: 0 }] });
    for (const value of [Number.NaN, Infinity, -Infinity, -1]) {
      expect(
        parseRuleBody(withAction({ conditions: [{ field: "amount", op: "gt", value }] })),
      ).toBeNull();
    }
  });

  it("parses string and number lists", () => {
    expect(
      parseRuleBody(
        withAction({
          conditions: [{ field: "account", op: "in", value: [" a ", 2, 0] }],
        }),
      ),
    ).toMatchObject({ conditions: [{ field: "account", op: "in", value: ["a", "2", "0"] }] });
    expect(
      parseRuleBody(withAction({ conditions: [{ field: "account", op: "in", value: [] }] })),
    ).toBeNull();
    expect(
      parseRuleBody(
        withAction({
          conditions: [
            { field: "account", op: "in", value: Array.from({ length: 51 }, () => "a") },
          ],
        }),
      ),
    ).toBeNull();
    for (const item of ["   ", "x".repeat(201), -1, Number.NaN, Infinity, true, null, {}]) {
      expect(
        parseRuleBody(
          withAction({ conditions: [{ field: "account", op: "in", value: ["ok", item] }] }),
        ),
      ).toBeNull();
    }
  });

  it("rejects unsupported value types", () => {
    expect(
      parseRuleBody(
        withAction({ conditions: [{ field: "merchant", op: "contains", value: true }] }),
      ),
    ).toBeNull();
    expect(
      parseRuleBody(
        withAction({ conditions: [{ field: "merchant", op: "contains", value: { a: 1 } }] }),
      ),
    ).toBeNull();
  });
});

describe("parseRuleBody actions parsing", () => {
  it("defaults actions and rejects malformed action containers", () => {
    expect(
      parseRuleBody({ field: "merchant", op: "contains", value: "shop", categoryId: 2 }),
    ).toMatchObject({
      categoryId: 2,
    });
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        categoryId: 2,
        actions: null,
      }),
    ).toMatchObject({ categoryId: 2 });
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        categoryId: 2,
        actions: undefined,
      }),
    ).toMatchObject({ categoryId: 2 });
    for (const actions of [5, "x", true, []]) {
      expect(
        parseRuleBody({ field: "merchant", op: "contains", value: "shop", actions }),
      ).toBeNull();
    }
  });

  it("validates category and kind actions", () => {
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: { setCategory: 3 },
      }),
    ).toMatchObject({ categoryId: 3, kind: undefined });
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: { setCategory: null, setNote: "ok" },
      }),
    ).toMatchObject({ actions: { setNote: "ok" } });
    for (const setCategory of [1.5, "3", 0]) {
      expect(
        parseRuleBody({
          field: "merchant",
          op: "contains",
          value: "shop",
          actions: { setCategory },
        }),
      ).toBeNull();
    }
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: { setKind: "income" },
      }),
    ).toMatchObject({ kind: "income" });
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: { setKind: null, setNote: "ok" },
      }),
    ).toMatchObject({ kind: undefined });
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: { setKind: "other" },
      }),
    ).toBeNull();
  });

  it("validates tags", () => {
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: { addTags: [" one ", "two"], removeTags: ["x"] },
      }),
    ).toMatchObject({ actions: { addTags: ["one", "two"], removeTags: ["x"] } });
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: { addTags: undefined, setNote: "ok" },
      }),
    ).toMatchObject({ actions: { setNote: "ok" } });
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: { removeTags: "x" },
      }),
    ).toBeNull();
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: { addTags: Array.from({ length: 21 }, (_, i) => `t${i}`) },
      }),
    ).toBeNull();
    for (const tag of [1, null, "  ", "x".repeat(51)]) {
      expect(
        parseRuleBody({
          field: "merchant",
          op: "contains",
          value: "shop",
          actions: { addTags: [tag] },
        }),
      ).toBeNull();
      expect(
        parseRuleBody({
          field: "merchant",
          op: "contains",
          value: "shop",
          actions: { removeTags: [tag] },
        }),
      ).toBeNull();
    }
  });

  it("validates owner, business percent, notes, payee, exclusion and destination", () => {
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: {
          setOwner: null,
          setBusinessPct: 0,
          setNote: null,
          setPayeeName: "Payee",
          excludeFromReports: true,
          setDestination: null,
        },
      }),
    ).toMatchObject({
      actions: {
        setOwner: null,
        setBusinessPct: 0,
        setNote: null,
        setPayeeName: "Payee",
        excludeFromReports: true,
        setDestination: null,
      },
    });
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: {
          setOwner: "me",
          setBusinessPct: 100,
          setNote: "note",
          setPayeeName: null,
          excludeFromReports: false,
          setDestination: 4,
        },
      }),
    ).toMatchObject({
      actions: {
        setOwner: "me",
        setBusinessPct: 100,
        setNote: "note",
        setPayeeName: null,
        excludeFromReports: false,
        setDestination: 4,
      },
    });
    for (const setOwner of [5, "x".repeat(201)]) {
      expect(
        parseRuleBody({ field: "merchant", op: "contains", value: "shop", actions: { setOwner } }),
      ).toBeNull();
    }
    for (const setBusinessPct of [1.5, -1, 101, "50"]) {
      expect(
        parseRuleBody({
          field: "merchant",
          op: "contains",
          value: "shop",
          actions: { setBusinessPct },
        }),
      ).toBeNull();
    }
    for (const key of ["setNote", "setPayeeName"] as const) {
      for (const value of [5, "x".repeat(201)]) {
        expect(
          parseRuleBody({
            field: "merchant",
            op: "contains",
            value: "shop",
            actions: { [key]: value },
          }),
        ).toBeNull();
      }
    }
    expect(
      parseRuleBody({
        field: "merchant",
        op: "contains",
        value: "shop",
        actions: { excludeFromReports: "yes" },
      }),
    ).toBeNull();
    for (const setDestination of [0, -1, 1.5, "5"]) {
      expect(
        parseRuleBody({
          field: "merchant",
          op: "contains",
          value: "shop",
          actions: { setDestination },
        }),
      ).toBeNull();
    }
  });
});

describe("parseRuleBody top-level validation", () => {
  it("validates legacy fields and conditions array length", () => {
    expect(parseRuleBody({})).toBeNull();
    expect(parseRuleBody({ field: "merchant", op: "contains", value: "shop" })).toBeNull();
    expect(parseRuleBody({ actions: action, conditions: [] })).toBeNull();
    expect(
      parseRuleBody({
        actions: action,
        conditions: Array.from({ length: 21 }, () => ({
          field: "merchant",
          op: "empty",
        })),
      }),
    ).toBeNull();
    expect(
      parseRuleBody({ actions: action, conditions: [{ field: "merchant", op: "empty" }] }),
    ).not.toBeNull();
    expect(
      parseRuleBody({ actions: action, field: "merchant", op: "contains", value: "shop" }),
    ).toMatchObject({
      field: "merchant",
      op: "contains",
      value: "shop",
    });
    expect(parseRuleBody({ actions: action, field: "merchant", value: "shop" })).toBeNull();
    expect(
      parseRuleBody({ actions: action, field: "bad", op: "contains", value: "shop" }),
    ).toBeNull();
    expect(
      parseRuleBody({ actions: action, field: "merchant", op: "in", value: "shop" }),
    ).toBeNull();
    expect(
      parseRuleBody({ actions: action, field: "merchant", op: "contains", value: 5 }),
    ).toBeNull();
    expect(
      parseRuleBody({ actions: action, field: "merchant", op: "contains", value: "   " }),
    ).toBeNull();
    expect(
      parseRuleBody({
        actions: action,
        field: "merchant",
        op: "contains",
        value: "x".repeat(201),
      }),
    ).toBeNull();
    expect(
      parseRuleBody({ actions: action, field: "amount", op: "gt", value: "50" }),
    ).toMatchObject({ conditions: [{ field: "amount", op: "gt", value: "50" }] });
  });

  it("validates root categoryId, kind and modes", () => {
    const base = { field: "merchant", op: "contains", value: "shop", actions: action };
    expect(parseRuleBody({ ...base, categoryId: 0 })).toBeNull();
    expect(parseRuleBody({ ...base, categoryId: 1.5 })).toBeNull();
    expect(parseRuleBody({ ...base, categoryId: "2" })).toBeNull();
    expect(parseRuleBody({ ...base, categoryId: 4 })).toMatchObject({ categoryId: 4 });
    expect(parseRuleBody({ ...base, categoryId: 4, actions: { setCategory: 9 } })).toMatchObject({
      categoryId: 9,
    });
    expect(parseRuleBody({ ...base, kind: "bad" })).toBeNull();
    expect(parseRuleBody({ ...base, kind: "income" })).toMatchObject({ kind: "income" });
    expect(
      parseRuleBody({ ...base, kind: "income", actions: { setKind: "transfer" } }),
    ).toMatchObject({
      kind: "transfer",
    });
    expect(parseRuleBody({ ...base, match: "both" })).toBeNull();
    expect(parseRuleBody({ ...base, match: "any" })).toMatchObject({ match: "any" });
    expect(parseRuleBody({ ...base, match: "all" })).toMatchObject({ match: "all" });
    expect(parseRuleBody({ ...base, stopOnMatch: "yes" })).toBeNull();
    expect(parseRuleBody({ ...base, stopOnMatch: false })).toMatchObject({ stopOnMatch: false });
    expect(parseRuleBody({ ...base, priority: 1.5 })).toBeNull();
    expect(parseRuleBody({ ...base, priority: 10_001 })).toBeNull();
    expect(parseRuleBody({ ...base, priority: -10_001 })).toBeNull();
    expect(parseRuleBody({ ...base, priority: -10_000 })).toMatchObject({ priority: -10_000 });
    expect(parseRuleBody({ ...base, enabled: "no" })).toBeNull();
    expect(parseRuleBody({ ...base, enabled: false })).toMatchObject({ enabled: false });
  });

  it("fills legacy columns and delegates deeper validation", () => {
    expect(
      parseRuleBody({
        actions: action,
        conditions: [{ field: "account", op: "in", value: ["a", "b"] }],
      }),
    ).toMatchObject({ field: "account", op: "in", value: "a,b" });
    expect(
      parseRuleBody({
        actions: action,
        conditions: [{ field: "merchant", op: "empty" }],
      }),
    ).toMatchObject({ field: "merchant", op: "empty", value: "" });
    expect(
      parseRuleBody({
        actions: action,
        conditions: [{ field: "description", op: "contains", value: "x" }],
      }),
    ).toMatchObject({ conditions: [{ field: "description", op: "contains", value: "x" }] });
    const described = parseRuleBody({
      actions: action,
      conditions: [{ field: "description", op: "contains", value: "x" }],
    });
    expect(described?.field).toBeUndefined();
    expect(described?.value).toBeUndefined();
    expect(
      parseRuleBody({
        actions: action,
        conditions: [{ field: "merchant", op: "contains", value: "." }],
      }),
    ).toBeNull();
    expect(
      parseRuleBody({
        actions: action,
        field: "merchant",
        op: "regex",
        value: "(a+)+$",
      }),
    ).toBeNull();
  });
});
