import { describe, expect, it } from "vitest";
import { parseRuleBody } from "@/server/rules/parse";

describe("parseRuleBody", () => {
  it("requires a positive safe integer category id", () => {
    expect(
      parseRuleBody({ field: "merchant", op: "contains", value: "x", categoryId: 7 }),
    ).toMatchObject({ categoryId: 7 });
    for (const categoryId of [-1, 0, 1.5, true, "7"]) {
      expect(
        parseRuleBody({ field: "merchant", op: "contains", value: "x", categoryId }),
      ).toBeNull();
    }
  });

  it("requires a positive safe id in the setCategory action too", () => {
    const conditions = [{ field: "merchant", op: "contains", value: "x" }];
    expect(parseRuleBody({ conditions, actions: { setCategory: 7 } })?.actions).toMatchObject({
      setCategory: 7,
    });
    for (const setCategory of [-1, 0, 1.5, 2 ** 53, "7"]) {
      expect(parseRuleBody({ conditions, actions: { setCategory } })).toBeNull();
    }
  });
});
