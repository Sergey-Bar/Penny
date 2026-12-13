import { describe, expect, it } from "vitest";
import {
  addMoney,
  allocateMoney,
  assertSameCurrency,
  money,
  moneyFromDecimal,
  parseMoneyToMinor,
  scaleMoney,
  subMoney,
  sumMoney,
  toDecimalString,
  zeroMoney,
} from "@penny/core/money";
import {
  addMonths,
  daysBetween,
  endOfMonth,
  israelDay,
  monthKey,
  todayInZone,
} from "@penny/core/dates";
import { convertMinor, MissingFxRateError } from "@penny/core/fx";
import { safeToSpend } from "@penny/core/safe-to-spend";

describe("core money", () => {
  it("parses and prints exact minor units", () => {
    expect(parseMoneyToMinor("12.34", "ILS")).toBe(1234n);
    expect(parseMoneyToMinor("-0.05", "ILS")).toBe(-5n);
    expect(parseMoneyToMinor("1000", "JPY")).toBe(1000n);
    expect(parseMoneyToMinor("0.00000001", "BTC")).toBe(1n);
    expect(toDecimalString(money("ILS", 1234n))).toBe("12.34");
    expect(toDecimalString(money("JPY", 1000n))).toBe("1000");
    expect(toDecimalString(money("ILS", -5n))).toBe("-0.05");
    expect(() => parseMoneyToMinor("1.234", "ILS")).toThrow(/more than 2 decimals/);
    expect(() => moneyFromDecimal("1e3", "ILS")).toThrow(/Invalid amount/);
  });

  it("adds, subtracts and rejects mixed currencies", () => {
    expect(addMoney(money("ILS", 100n), money("ILS", 5n)).minor).toBe(105n);
    expect(subMoney(money("ILS", 100n), money("ILS", 5n)).minor).toBe(95n);
    expect(sumMoney([money("ILS", 1n), money("ILS", 2n), money("ILS", 3n)]).minor).toBe(6n);
    expect(() => addMoney(money("ILS", 1n), money("USD", 1n))).toThrow(/Cannot combine/);
    expect(() => assertSameCurrency(money("ILS", 0n), money("USD", 0n))).toThrow();
    expect(zeroMoney("ILS").minor).toBe(0n);
  });

  it("rounds a rate once, half-to-even", () => {
    expect(scaleMoney(money("ILS", 100n), "1.005").minor).toBe(100n);
    expect(scaleMoney(money("ILS", 101n), "1.005").minor).toBe(102n);
    expect(() => scaleMoney(money("ILS", 100n), "0")).toThrow(/positive/);
    expect(() => scaleMoney(money("ILS", 100n), "-1")).toThrow(/positive/);
  });

  it("allocates with largest remainder and never loses a cent", () => {
    const parts = allocateMoney(money("ILS", 10_000n), [1, 1, 1]);
    expect(parts.map((part) => part.minor)).toEqual([3334n, 3333n, 3333n]);
    expect(parts.reduce((sum, part) => sum + part.minor, 0n)).toBe(10_000n);
    const negative = allocateMoney(money("ILS", -11n), [1, 1]);
    expect(negative.map((part) => part.minor)).toEqual([-5n, -6n]);
  });
});

describe("core FX", () => {
  const rates = [
    { currency: "USD", ilsPerUnit: "3.7", asOf: "2026-12-13" },
    { currency: "EUR", ilsPerUnit: "4.0", asOf: "2026-12-13" },
  ];

  it("converts through ILS and rounds once", () => {
    const result = convertMinor(money("USD", 10_000n), "EUR", rates, "2026-12-13");
    expect(result.currency).toBe("EUR");
    expect(result.minor).toBe(9250n);
  });

  it("throws on a missing rate instead of treating it as zero", () => {
    expect(() => convertMinor(money("GBP", 100n), "ILS", rates, "2026-12-13")).toThrow(
      MissingFxRateError,
    );
  });
});

describe("core dates", () => {
  it("keeps calendar arithmetic in UTC and clamps month ends", () => {
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonths("2025-01-31", 1)).toBe("2025-02-28");
    expect(addMonths("2024-12-31", 2)).toBe("2025-02-28");
    expect(endOfMonth("2024-02-10")).toBe("2024-02-29");
    expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2);
    expect(monthKey("2024-01-31", 1)).toBe("2024-02");
    expect(monthKey("2024-01-31", -1)).toBe("2023-12");
  });

  it("uses the named zone for today and an instant", () => {
    const eveningUtc = new Date("2026-12-13T22:30:00Z");
    expect(todayInZone("Asia/Jerusalem", eveningUtc)).toBe("2026-12-14");
    expect(israelDay("2026-12-13T22:30:00Z")).toBe("2026-12-14");
    expect(israelDay("2026-12-13")).toBe("2026-12-13");
  });
});

describe("safe to spend", () => {
  it("protects commitments, buffer and goals before calling cash safe", () => {
    const result = safeToSpend({
      income: money("ILS", 20_000n),
      committed: money("ILS", 12_000n),
      buffer: money("ILS", 3_000n),
      goals: money("ILS", 2_000n),
      daysRemaining: 30,
    });
    expect(result.available.minor).toBe(3_000n);
    expect(result.perDay.minor).toBe(100n);
    expect(result.overspent).toBe(false);
  });

  it("flags an overspend and does not return a negative daily amount", () => {
    const result = safeToSpend({
      income: money("ILS", 1_000n),
      committed: money("ILS", 900n),
      buffer: money("ILS", 200n),
      goals: money("ILS", 100n),
      daysRemaining: 10,
    });
    expect(result.overspent).toBe(true);
    expect(result.available.minor).toBe(0n);
    expect(result.perDay.minor).toBe(0n);
  });
});
