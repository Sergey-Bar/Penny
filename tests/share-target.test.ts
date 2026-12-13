import { describe, expect, it } from "vitest";
import { parseSharedCharge } from "@/lib/share-target";

describe("parseSharedCharge", () => {
  it("lifts a shekel amount and the merchant", () => {
    expect(parseSharedCharge({ text: "שילמת ₪45.90 בסופר" })).toEqual({
      description: "שילמת בסופר",
      amount: "45.90",
    });
  });

  it("accepts a comma decimal and a currency code", () => {
    expect(parseSharedCharge({ title: "Coffee", text: "ILS 12,5" })).toEqual({
      description: "Coffee",
      amount: "12.5",
    });
  });

  it("does not repeat the title when the text already contains it", () => {
    expect(parseSharedCharge({ title: "סופר", text: "שילמת ₪45.90 בסופר" })).toEqual({
      description: "שילמת בסופר",
      amount: "45.90",
    });
  });

  it("does not invent an amount from a url", () => {
    expect(
      parseSharedCharge({ text: "https://example.com/receipt/12345", url: "https://example.com" }),
    ).toEqual({ description: "", amount: "" });
  });

  it("keeps an amount-less description", () => {
    expect(parseSharedCharge({ text: "  Payment to the gardener " })).toEqual({
      description: "Payment to the gardener",
      amount: "",
    });
  });
});
