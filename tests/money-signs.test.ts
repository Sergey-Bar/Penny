import { afterEach, describe, expect, it } from "vitest";
import {
  formatMoney,
  formatNumber,
  formatPercent,
  resetDisplayBase,
  setDisplayBase,
  shekels,
} from "@/lib/money";
import { parseAmount } from "@/lib/quick-add";

const LRI = "\u2066";
const PDI = "\u2069";

describe("signed money and percent display", () => {
  afterEach(() => resetDisplayBase());

  it("isolates a signed percent so the minus stays in front inside Hebrew", () => {
    expect(formatPercent(-12.3, "he")).toBe(`${LRI}\u221212.3%${PDI}`);
  });

  it("shekels can show the plus sign and keeps the display base", () => {
    expect(shekels(1200, "he", "always")).toBe(`${LRI}+\u20AA1,200${PDI}`);
    expect(shekels(-1200, "he", "always")).toBe(`${LRI}\u2212\u20AA1,200${PDI}`);
    expect(shekels(1200, "he")).toBe(`${LRI}\u20AA1,200${PDI}`);
    setDisplayBase({ code: "USD", rate: 4 });
    expect(shekels(400, "en", "always")).toMatch(/^\u2066\+.*100\.00\u2069$/);
  });

  it("formats plain numbers in the Russian locale's own style", () => {
    expect(formatNumber(1234.5, "ru", 1)).toBe(
      (1234.5).toLocaleString("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    );
    expect(formatNumber(1234.5, "ru", 1)).not.toBe("1,234.5");
  });
});

describe("amount fields accept grouped input", () => {
  it.each([
    ["1,200", 1200],
    ["1,200.50", 1200.5],
    ["12,5", 12.5],
    ["₪ 1,000", 1000],
    ["", null],
    ["abc", null],
  ])("%s -> %s", (raw, expected) => {
    expect(parseAmount(raw)).toBe(expected);
  });
});

it("keeps the minus sign on a negative value that is not finite", () => {
  expect(formatMoney(Number.NEGATIVE_INFINITY)).toContain("\u2212");
});
