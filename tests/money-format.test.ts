import { describe, expect, it } from "vitest";
import {
  compactShekels,
  fmt,
  formatCompactNumber,
  formatCurrency,
  formatMoney,
  formatMoneyCompact,
  formatPercent,
  formatUnit,
  roundCents,
  roundSums,
  shekels,
  signedShekels,
} from "@/lib/money";

// Every ₪ string is wrapped in a left-to-right isolate so the sign stays in front inside Hebrew text.
// Built from code points: bidi controls written into source are a Trojan Source risk, and Prettier unescapes "\u…".
const LRI = String.fromCodePoint(0x2066);
const PDI = String.fromCodePoint(0x2069);
const LRM = String.fromCodePoint(0x200e);
const RLM = String.fromCodePoint(0x200f);
const iso = (s: string) => `${LRI}${s}${PDI}`;

describe("fmt", () => {
  it("rounds to whole shekels by default, with thousands separators", () => {
    expect(fmt(1234567.891, "en")).toBe("1,234,568");
    expect(fmt(1234567.891, "he")).toBe("1,234,568");
    expect(fmt(0, "en")).toBe("0");
  });

  it("pads and rounds to the asked number of digits", () => {
    expect(fmt(1234.5, "en", 2)).toBe("1,234.50");
    expect(fmt(0, "he", 2)).toBe("0.00");
    expect(fmt(1.005, "en", 1)).toBe("1.0");
    expect(fmt(2.5, "en")).toBe("3"); // half away from zero, as people round money
  });

  it("formats Hebrew with the he-IL locale (a left-to-right mark before a minus), English with en-US", () => {
    expect(fmt(-1234.5, "he", 1)).toBe(`${LRM}-1,234.5`);
    expect(fmt(-1234.5, "en", 1)).toBe("-1,234.5");
    // Anything that is not "he" is English.
    expect(fmt(-1234.5, "fr", 1)).toBe("-1\u202f234,5");
  });
});

describe("shekels", () => {
  it("puts the shekel sign before the amount, inside one LTR run", () => {
    expect(shekels(1234, "he")).toBe(iso("₪1,234"));
    expect(shekels(1234.6, "en")).toBe(iso("₪1,235"));
  });

  it("shows a negative amount with a real minus sign in front of ₪", () => {
    expect(shekels(-1234, "he")).toBe(iso("−₪1,234"));
    expect(shekels(-1234, "en")).toBe(iso("−₪1,234"));
  });

  it("shows zero, and negative zero, without a sign", () => {
    expect(shekels(0, "he")).toBe(iso("₪0"));
    expect(shekels(-0, "he")).toBe(iso("₪0"));
  });
});

describe("signedShekels", () => {
  it("marks income with + and spending with −, and zero with neither", () => {
    expect(signedShekels(500, "en")).toBe(iso("+₪500"));
    expect(signedShekels(-500, "en")).toBe(iso("−₪500"));
    expect(signedShekels(0, "en")).toBe(iso("₪0"));
  });

  it("keeps the asked digits", () => {
    expect(signedShekels(12.5, "he", 2)).toBe(iso("+₪12.50"));
    expect(signedShekels(-0.25, "he", 2)).toBe(iso("−₪0.25"));
    expect(signedShekels(1999.99, "en")).toBe(iso("+₪2,000"));
  });
});

describe("compactShekels", () => {
  it("shortens thousands, millions and billions, one decimal at most", () => {
    expect(compactShekels(1500, "en")).toBe(iso("₪1.5K"));
    expect(compactShekels(1_249_999, "en")).toBe(iso("₪1.2M"));
    expect(compactShekels(1_200_000_000, "en")).toBe(iso("₪1.2B"));
    expect(compactShekels(999, "en")).toBe(iso("₪999"));
  });

  it("drops the bidi marks Hebrew formatting adds, so the isolate alone controls direction", () => {
    const he = compactShekels(950_500, "he");
    expect(he).toBe(iso("₪950.5K"));
    expect(he.includes(LRM) || he.includes(RLM)).toBe(false);
    expect(compactShekels(-2_700_000, "he")).toBe(iso("−₪2.7M"));
  });

  it("shows zero without a sign", () => {
    expect(compactShekels(0, "he")).toBe(iso("₪0"));
  });
});

describe("formatMoney", () => {
  it("is the same implementation the legacy helpers use", () => {
    expect(formatMoney(1234, { locale: "en" })).toBe(shekels(1234, "en"));
    expect(formatMoney(-1234, { locale: "he" })).toBe(shekels(-1234, "he"));
    expect(formatMoney(12.5, { locale: "he", digits: 2, sign: "always" })).toBe(
      signedShekels(12.5, "he", 2),
    );
    expect(formatMoneyCompact(1500, { locale: "en" })).toBe(compactShekels(1500, "en"));
  });

  it("formats foreign currencies and fixed digits", () => {
    expect(formatMoney(12.5, { locale: "en-US", currency: "USD", digits: 2 })).toBe(iso("$12.50"));
    expect(formatMoney(-12.5, { locale: "en-US", currency: "USD", digits: 2 })).toBe(
      iso("\u2212$12.50"),
    );
    expect(
      formatMoney(4, {
        locale: "en-US",
        currency: "USD",
        digits: 2,
        sign: "always",
        currencyDisplay: "code",
      }),
    ).toContain("USD");
  });

  it("uses the currency's own minor units when digits are not forced", () => {
    expect(formatMoney(1234, { locale: "en-US", currency: "JPY" })).toBe(iso("¥1,234"));
    expect(formatMoney(1234.567, { locale: "en-US", currency: "KWD" })).toBe(
      iso("KWD\u00a01,234.567"),
    );
  });

  it("drops a negative sign when the amount rounds to zero", () => {
    expect(formatMoney(-0.4, { locale: "en" })).toBe(iso("₪0"));
    expect(formatMoney(-0.001, { locale: "en-US", currency: "USD" })).toBe(iso("$0.00"));
    expect(formatPercent(-0.04, "en", 1)).toBe(`${LRI}0.0%${PDI}`);
    expect(formatMoneyCompact(-0.04, { locale: "en" })).toBe(iso("₪0"));
  });

  it("keeps the sign and currency only when the amount is private", () => {
    const hidden = formatMoney(-1234, { locale: "en", privacy: true });
    expect(hidden).toBe(iso("\u2212\u20AA\u2022\u2022\u2022"));
    expect(hidden).not.toMatch(/\d/);
  });

  it("marks income when asked and never marks zero", () => {
    expect(formatMoney(500, { locale: "en", sign: "always" })).toBe(iso("+\u20AA500"));
    expect(formatMoney(0, { locale: "en", sign: "always" })).toBe(iso("\u20AA0"));
  });

  it("handles privacy, compact and unknown currencies without leaking a number", () => {
    expect(formatMoney(12.5, { locale: "en-US", currency: "USD", privacy: true })).toBe(
      iso("$" + "\u2022\u2022\u2022"),
    );
    expect(formatMoney(1500, { locale: "en-US", currency: "USD", compact: true })).toBe(
      iso("$1.5K"),
    );
    // An unknown code is shown literally; a malformed code falls back instead of throwing.
    expect(formatMoney(12.5, { locale: "en", currency: "ZZZ", digits: 2 })).toBe(
      iso("ZZZ\u00a012.50"),
    );
    expect(formatMoney(12.5, { locale: "en", currency: "US", digits: 2 })).toBe(iso("US12.50"));
    expect(formatMoney(5, { locale: "en", currency: "ils" })).toBe(iso("\u20AA5"));
    // A malformed code in a private cell takes the symbol-fallback path.
    expect(formatMoney(5, { locale: "en", currency: "US", privacy: true })).toBe(
      iso("US" + "\u2022\u2022\u2022"),
    );
    // An empty locale falls back to the app's English-Israel default.
    expect(formatMoney(5, { locale: "" })).toBe(iso("\u20AA5"));
  });
});

describe("roundCents", () => {
  it("rounds half-up at the agora without float drift", () => {
    expect(roundCents(1.005)).toBe(1.01);
    expect(roundCents(0.1 + 0.2)).toBe(0.3);
    expect(roundCents(2.675)).toBe(2.68);
    expect(roundCents(10)).toBe(10);
    expect(roundCents(1.004)).toBe(1);
    expect(Object.is(roundCents(-0.001), -0)).toBe(false);
    expect(roundCents(-0.001)).toBe(0);
  });

  it("rounds negatives symmetrically (half away from zero)", () => {
    expect(roundCents(-1.005)).toBe(-1.01);
    expect(roundCents(-2.675)).toBe(-2.68);
    expect(roundCents(-0.001)).toBe(0);
    expect(roundCents(-1.004)).toBe(-1);
  });

  it("returns 0 for values that are not a number of shekels", () => {
    expect(roundCents(Number.NaN)).toBe(0);
    expect(roundCents(Number.POSITIVE_INFINITY)).toBe(0);
    expect(roundCents(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it("keeps large amounts exact to the agora", () => {
    expect(roundCents(1_234_567.891)).toBe(1_234_567.89);
    expect(roundCents(-9_999_999.995)).toBe(-10_000_000);
  });
});

describe("roundSums", () => {
  it("rounds only the named numeric fields of every row, in place", () => {
    const rows = [
      { total: 0.1 + 0.2, count: 3.333, label: "a" },
      { total: -1.005, count: 1.5, label: "b" },
    ];
    const out = roundSums(rows, "total");
    expect(out).toBe(rows);
    expect(rows).toEqual([
      { total: 0.3, count: 3.333, label: "a" },
      { total: -1.01, count: 1.5, label: "b" },
    ]);
  });

  it("accepts a single row and several keys", () => {
    const row = { income: 100.004, spent: 0.1 + 0.7, note: "x" };
    expect(roundSums(row, "income", "spent")).toBe(row);
    expect(row).toEqual({ income: 100, spent: 0.8, note: "x" });
  });

  it("leaves null sums (SUM over no rows) and non-numbers alone, and skips missing rows", () => {
    const rows = [{ total: null as number | null }, undefined as never, { total: 1.239 }];
    roundSums(rows, "total");
    expect(rows[0]).toEqual({ total: null });
    expect(rows[2]).toEqual({ total: 1.24 });
    const text: { total: unknown } = { total: "1.239" };
    roundSums(text, "total");
    expect(text.total).toBe("1.239");
  });
});

describe("French, Russian and Hebrew number formats", () => {
  const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

  it("uses the decimal comma for short numbers and units", () => {
    for (const locale of ["fr", "fr-FR", "ru"])
      expect(plain(formatCompactNumber(1500, locale))).toMatch(/^1,5 /);
    expect(formatCompactNumber(1500, "en")).toBe("1.5K");
    expect(formatCompactNumber(1500, "he")).toBe("1.5K");
    for (const locale of ["fr", "fr-FR", "ru", "he", "en"])
      expect(formatUnit(3, "minute", locale)).toContain("3");
  });

  it("formats absolute amounts in shekels and in other currencies", () => {
    for (const locale of ["fr", "fr-FR", "ru", "ru-RU"]) {
      expect(plain(formatCurrency(-1234.5, "ILS", locale))).toBe("₪1 234,50");
      expect(plain(formatCurrency(-1234.5, "EUR", locale))).toBe("1 234,50 €");
    }
    expect(formatCurrency(-1234.5, "ILS")).toBe("₪1,234.50");
    expect(formatCurrency(-1234.5, "EUR")).toBe("€1,234.50");
  });

  it("treats the full French tag like the short one", () => {
    for (const currency of ["ILS", "USD"])
      expect(formatMoney(1234, { currency, locale: "fr-FR" })).toBe(
        formatMoney(1234, { currency, locale: "fr" }),
      );
  });
});
