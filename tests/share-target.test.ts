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

  it("reads thousands separators without leaving stray digits in the description", () => {
    expect(parseSharedCharge({ text: "Supermarket ₪1,234.56" })).toEqual({
      description: "Supermarket",
      amount: "1234.56",
    });
    expect(parseSharedCharge({ title: "Order", text: "1.234,56 ILS" })).toEqual({
      description: "Order ILS",
      amount: "1234.56",
    });
    expect(parseSharedCharge({ text: "שופרסל 1,234 ש״ח" })).toEqual({
      description: "שופרסל ש״ח",
      amount: "1234",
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
