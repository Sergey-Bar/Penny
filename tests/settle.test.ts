import { describe, expect, it } from "vitest";
import {
  DEFAULT_RULE,
  ledger,
  parseSplitRule,
  parseSplitRules,
  type SettleRow,
} from "@/lib/settle";
import { childSummary } from "@/lib/kids";

const acc = { A: "me", B: "p" };
const row = (
  date: string,
  amount: number,
  owner: string | null,
  accountNumber: string,
): SettleRow => ({ id: 1, date, amount, owner, accountNumber, description: "x" });

describe("ledger", () => {
  it("splits shared costs 50/50 and counts one-sided costs in full", () => {
    const rows = [
      row("2026-01-02", -100, "shared", "A"), // +50
      row("2026-01-03", -40, "shared", "B"), // -20
      row("2026-01-04", -30, "p", "A"), // +30
      row("2026-01-05", -10, "me", "B"), // -10
      row("2026-01-06", -99, "me", "A"), // own cost, nothing
    ];
    expect(ledger(rows, acc, "me", "p", DEFAULT_RULE, [], "2026-12-31").balance).toBe(50);
  });

  it("uses a custom share, nets refunds and ignores future rows", () => {
    const rows = [
      row("2026-01-02", -100, "shared", "A"),
      row("2026-01-03", 20, "shared", "A"),
      row("2027-01-01", -100, "shared", "A"),
    ];
    expect(
      ledger(rows, acc, "me", "p", { myShare: 70, support: null }, [], "2026-12-31").balance,
    ).toBe(24);
    // Refund into the partner's account on their shared purchase: they owe me less.
    expect(
      ledger(
        [row("2026-01-02", -40, "shared", "B"), row("2026-01-04", 40, "shared", "B")],
        acc,
        "me",
        "p",
        DEFAULT_RULE,
        [],
        "2026-12-31",
      ).balance,
    ).toBe(0);
  });

  it("carries an unpaid remainder past a partial settle-up, and flips on overpay", () => {
    const rows = [row("2026-01-02", -100, "shared", "A"), row("2026-02-02", -10, "shared", "A")];
    const partial = ledger(
      rows,
      acc,
      "me",
      "p",
      DEFAULT_RULE,
      [{ id: 1, counterpart: "p", date: "2026-01-31", amount: 30 }],
      "2026-12-31",
    );
    expect(partial.balance).toBe(25); // 50 - 30 paid + 5
    expect(partial.lines.map((l) => l.kind)).toEqual(["shared", "carry"]);
    const over = ledger(
      rows,
      acc,
      "me",
      "p",
      DEFAULT_RULE,
      [{ id: 1, counterpart: "p", date: "2026-01-31", amount: 60 }],
      "2026-12-31",
    );
    expect(over.balance).toBe(-5); // they overpaid by 10, then owe 5
  });

  it("rounds to agorot", () => {
    const rows = [
      row("2026-01-02", -0.03, "shared", "A"),
      row("2026-01-02", -33.33, "shared", "A"),
      row("2026-01-02", -0.01, "shared", "A"),
    ];
    const l = ledger(rows, acc, "me", "p", { myShare: 33, support: null }, [], "2026-12-31");
    expect(l.balance).toBe(Math.round(l.lines.reduce((s, x) => s + x.amount, 0) * 100) / 100);
    expect(Number.isInteger(Math.round(l.balance * 100))).toBe(true);
    expect(l.balance).toBeCloseTo(22.36, 2); // 0.02 + 22.33 + 0.01
  });

  it("zeroes from the last settle-up date", () => {
    const rows = [row("2026-01-02", -100, "shared", "A"), row("2026-02-02", -10, "shared", "A")];
    const entries = [
      { id: 1, counterpart: "p", date: "2026-01-31", amount: 50 },
      { id: 2, counterpart: "q", date: "2026-03-01", amount: 1 },
    ];
    const l = ledger(rows, acc, "me", "p", DEFAULT_RULE, entries, "2026-12-31");
    expect(l.balance).toBe(5);
    expect(l.since).toBe("2026-01-31");
  });

  it("counts child support per month", () => {
    const rule = {
      myShare: 50,
      support: { monthly: 1000, direction: "pay" as const, start: "2025-11" },
    };
    expect(ledger([], acc, "me", "p", rule, [], "2026-02-15").balance).toBe(-4000);
    const after = [{ id: 1, counterpart: "p", date: "2026-01-10", amount: 3000 }];
    expect(ledger([], acc, "me", "p", rule, after, "2026-02-15").balance).toBe(-1000);
  });

  it("adds received support month by month and rolls December into January", () => {
    const received = {
      myShare: 50,
      support: { monthly: 100, direction: "receive" as const, start: "2025-12" },
    };
    const l = ledger([], acc, "me", "p", received, [], "2026-02-15");

    expect(l.balance).toBe(300);
    expect(l.lines.map((line) => line.kind)).toEqual(["support", "support", "support"]);
  });

  it("adds no support before its start month and ignores zero rows or unknown accounts", () => {
    const future = {
      myShare: 50,
      support: { monthly: 100, direction: "pay" as const, start: "2027-01" },
    };
    expect(ledger([], acc, "me", "p", future, [], "2026-12-31").balance).toBe(0);

    const rows = [
      row("2026-01-02", 0, "shared", "A"),
      row("2027-01-01", -100, "shared", "A"),
      row("2026-01-03", -50, "shared", "C"),
    ];
    const ignored = ledger(rows, acc, "me", "p", DEFAULT_RULE, [], "2026-12-31");
    expect(ignored.lines).toEqual([]);
    expect(ignored.balance).toBe(0);
  });

  it("takes the owner from the account when a row has none", () => {
    const l = ledger(
      [row("2026-01-02", -100, null, "A")],
      acc,
      "me",
      "p",
      DEFAULT_RULE,
      [],
      "2026-12-31",
    );

    expect(l.balance).toBe(0);
    expect(l.lines).toEqual([]);
  });

  it("drops a carry line once a settle-up clears the balance", () => {
    const l = ledger(
      [row("2026-01-02", -100, "shared", "A")],
      acc,
      "me",
      "p",
      DEFAULT_RULE,
      [{ id: 1, counterpart: "p", date: "2026-01-31", amount: 50 }],
      "2026-12-31",
    );

    expect(l.since).toBe("2026-01-31");
    expect(l.lines).toEqual([]);
    expect(l.balance).toBe(0);
  });
});

describe("parseSplitRule(s)", () => {
  it("validates input", () => {
    expect(() => parseSplitRule({ myShare: 120 })).toThrow();
    expect(() =>
      parseSplitRule({ myShare: 50, support: { monthly: 1, direction: "x", start: "2026-01" } }),
    ).toThrow();
    expect(
      parseSplitRules({ p: { myShare: 40 }, gone: { myShare: 1 }, bad: {} }, ["p", "bad"]),
    ).toEqual({ p: { myShare: 40, support: null } });
  });

  it("accepts the full 0-100 share range and a valid support rule", () => {
    expect(parseSplitRule({ myShare: 0 })).toEqual({ myShare: 0, support: null });
    expect(parseSplitRule({ myShare: 100 })).toEqual({ myShare: 100, support: null });
    expect(
      parseSplitRule({
        myShare: 35,
        support: { monthly: 1200, direction: "receive", start: "2025-12" },
      }),
    ).toEqual({
      myShare: 35,
      support: { monthly: 1200, direction: "receive", start: "2025-12" },
    });
  });

  it("rejects a share outside 0-100 and non-numeric values", () => {
    for (const myShare of [-1, 101, "50", null, Number.NaN, Infinity]) {
      expect(() => parseSplitRule({ myShare }), String(myShare)).toThrow();
    }
  });

  it("rejects bad support amounts, directions and months", () => {
    const support = (patch: Record<string, unknown>) => ({
      myShare: 50,
      support: { monthly: 1000, direction: "pay", start: "2026-01", ...patch },
    });
    for (const monthly of [0, -1, Infinity, 10_000_001, "1000"]) {
      expect(() => parseSplitRule(support({ monthly })), String(monthly)).toThrow();
    }
    expect(() => parseSplitRule(support({ direction: "send" }))).toThrow();
    expect(() => parseSplitRule(support({ start: "2026-13" }))).toThrow();
    expect(() => parseSplitRule(support({ start: "2026-1" }))).toThrow();
    expect(() => parseSplitRule({ myShare: 50, support: "none" })).toThrow();
  });

  it("drops members that are absent and entries that no longer parse", () => {
    const stored = {
      p: { myShare: 40 },
      q: { myShare: 20 },
      bad: { myShare: 500 },
      alsoBad: "no",
    };

    expect(parseSplitRules(stored, ["p", "bad", "alsoBad"])).toEqual({
      p: { myShare: 40, support: null },
    });
    expect(parseSplitRules(null, ["p"])).toEqual({});
    const proto = parseSplitRules(JSON.parse('{"__proto__":{"myShare":50}}'), ["__proto__"]);
    expect(Object.hasOwn(proto, "__proto__")).toBe(true);
    expect(proto["__proto__"]).toEqual({ myShare: 50, support: null });
  });
});

describe("childSummary", () => {
  it("totals month, year and top categories", () => {
    const s = childSummary(
      [
        { date: "2026-03-02", amount: -100, category: "חוגים" },
        { date: "2026-01-02", amount: -50, category: "בגדים" },
        { date: "2026-03-05", amount: 20, category: "חוגים" },
        { date: "2025-03-05", amount: -999, category: "חוגים" },
      ],
      "2026-03",
    );
    expect(s).toEqual({
      month: 80,
      year: 130,
      top: [
        { category: "חוגים", total: 80 },
        { category: "בגדים", total: 50 },
      ],
    });
  });
});
