import { describe, expect, it } from "vitest";
import { beneficiarySources } from "@/lib/beneficiary-review";

describe("beneficiary review", () => {
  it("lists policies with a beneficiary and estate/legacy/care documents only", () => {
    expect(
      beneficiarySources(
        [
          { id: 1, name: "Life", beneficiary: "Dana" },
          { id: 2, name: "Car", beneficiary: null },
          { id: 3, name: "Home", beneficiary: "  " },
        ],
        [
          { id: 10, name: "Will", category: "estate" },
          { id: 11, name: "Passwords", category: "legacy" },
          { id: 12, name: "POA", category: "care" },
          { id: 13, name: "Receipt", category: "receipt" },
        ],
      ),
    ).toEqual([
      { key: "insurance-1", title: "Life", source: "insurance", detail: "Dana" },
      { key: "vault-10", title: "Will", source: "vault", detail: "estate" },
      { key: "vault-11", title: "Passwords", source: "vault", detail: "legacy" },
      { key: "vault-12", title: "POA", source: "vault", detail: "care" },
    ]);
  });
});
