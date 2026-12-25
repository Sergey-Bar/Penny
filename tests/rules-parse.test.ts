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
});
