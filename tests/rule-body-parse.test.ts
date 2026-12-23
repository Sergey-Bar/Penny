import { describe, expect, it } from "vitest";
import { parseRuleBody } from "@/server/rules/parse";

const condition = { field: "merchant", op: "contains", value: "shop" };
const body = (extra: Record<string, unknown>) => ({
  conditions: [condition],
  actions: { setKind: "expense" },
  ...extra,
});
const withActions = (actions: unknown) => parseRuleBody(body({ actions }));
const withCondition = (c: unknown) => parseRuleBody(body({ conditions: [c] }));

describe("parseRuleBody", () => {
  it("fills the defaults and the legacy columns", () => {
    expect(parseRuleBody(body({}))).toMatchObject({
      match: "all",
      stopOnMatch: true,
      priority: 0,
      enabled: true,
      field: "merchant",
      op: "contains",
      value: "shop",
      kind: "expense",
    });
    expect(
      parseRuleBody({ field: "merchant", op: "equals", value: " Cafe ", categoryId: 4 }),
    ).toMatchObject({ value: "Cafe", categoryId: 4 });
  });

  it("keeps every valid action", () => {
    const actions = {
      setCategory: 3,
      setKind: "expense",
      addTags: ["a"],
      removeTags: ["b"],
      setOwner: null,
      setBusinessPct: 50,
      setNote: "n",
      setPayeeName: null,
      excludeFromReports: true,
      setDestination: 2,
    };
    expect(withActions(actions)?.actions).toMatchObject(actions);
  });

  it.each([
    [[]],
    [{ setCategory: 1.5 }],
    [{ setKind: "gift" }],
    [{ addTags: "a" }],
    [{ addTags: [1] }],
    [{ removeTags: [" "] }],
    [{ setOwner: 5 }],
    [{ setBusinessPct: 101 }],
    [{ setNote: 5 }],
    [{ excludeFromReports: "yes" }],
    [{ setDestination: 0 }],
  ])("rejects the action %j", (actions) => {
    expect(withActions(actions)).toBeNull();
  });

  it.each([
    [null],
    [[]],
    [{ ...condition, field: "color" }],
    [{ ...condition, op: "gt" }],
    [{ field: "merchant", op: "contains" }],
    [{ ...condition, value: " " }],
    [{ field: "amount", op: "gt", value: -1 }],
    [{ ...condition, value: true }],
    [{ field: "account", op: "in", value: [] }],
    [{ field: "account", op: "in", value: [" "] }],
    [{ field: "account", op: "in", value: [{}] }],
  ])("rejects the condition %j", (c) => {
    expect(withCondition(c)).toBeNull();
  });

  it("accepts number, list and empty conditions", () => {
    expect(withCondition({ field: "amount", op: "gt", value: 10 })).toMatchObject({ value: "10" });
    expect(withCondition({ field: "account", op: "in", value: [" a ", 7] })?.value).toBe("a,7");
  });

  it.each([
    [{ conditions: [] }],
    [{ categoryId: -1 }],
    [{ kind: "gift" }],
    [{ match: "some" }],
    [{ stopOnMatch: 1 }],
    [{ priority: 10_001 }],
    [{ enabled: "no" }],
  ])("rejects the body field %j", (extra) => {
    expect(parseRuleBody(body(extra))).toBeNull();
  });

  it("rejects a missing or half-written rule", () => {
    expect(parseRuleBody(null)).toBeNull();
    expect(parseRuleBody({})).toBeNull();
    expect(parseRuleBody({ field: "merchant", op: "contains", value: "" })).toBeNull();
  });
});
