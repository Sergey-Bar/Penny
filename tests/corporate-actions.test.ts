import { describe, expect, it } from "vitest";
import {
  eventsFromTrades,
  holdingFromEvents,
  parseHoldingEvent,
  splitAdjustedBasis,
  totalReturn,
  type HoldingEvent,
} from "@/lib/corporate-actions";

const event = (id: number, over: Partial<HoldingEvent>): HoldingEvent => ({
  id,
  date: "2026-01-01",
  kind: "buy",
  quantity: 1,
  price: 0,
  fee: 0,
  ...over,
});

describe("corporate actions", () => {
  it("a split multiplies units and keeps the total cost, so value does not move", () => {
    const position = holdingFromEvents([
      event(1, { date: "2026-01-01", kind: "buy", quantity: 10, price: 100, fee: 10 }),
      event(2, { date: "2026-06-01", kind: "split", quantity: 2 }),
    ]);
    expect(position.quantity).toBe(20);
    expect(position.costBasis).toBe(1_010);
    expect(position.lastSplitRatio).toBe(2);
    expect(position.splits).toBe(1);
    expect(splitAdjustedBasis(1_010, 10, 2).costPerUnit).toBe(50.5);
  });

  it("keeps split-adjusted basis finite for non-finite ratios", () => {
    expect(splitAdjustedBasis(100, 10, Number.NaN)).toEqual({
      quantity: 0,
      costBasis: 100,
      costPerUnit: 0,
    });
    expect(splitAdjustedBasis(100, 10, Number.POSITIVE_INFINITY)).toEqual({
      quantity: 0,
      costBasis: 100,
      costPerUnit: 0,
    });
  });

  it("records a dividend gross, the tax withheld and the net", () => {
    const position = holdingFromEvents([
      event(1, { kind: "dividend", price: 1_000, taxWithheld: 250, source: "Broker statement" }),
      event(2, { date: "2026-02-01", kind: "withholding", price: 50 }),
    ]);
    expect(position.dividendsGross).toBe(1_000);
    expect(position.dividendTax).toBe(300);
    expect(position.dividendsNet).toBe(700);
  });

  it("does not count a dividend as price return and adds it to the total return", () => {
    const position = holdingFromEvents([
      event(1, { kind: "buy", quantity: 10, price: 100, fee: 0 }),
      event(2, { date: "2026-03-01", kind: "dividend", price: 100, taxWithheld: 25 }),
      event(3, { date: "2026-04-01", kind: "sell", quantity: 5, price: 120, fee: 1 }),
    ]);
    const result = totalReturn(position, 600);
    expect(result.unrealized).toBe(600 - position.costBasis);
    expect(result.realized).toBe(position.realized);
    expect(result.dividends).toBe(75);
    expect(result.total).toBe(600 - position.costBasis + position.realized + 75);
  });

  it("keeps a sale, a split and a later sale coherent", () => {
    const position = holdingFromEvents([
      event(1, { kind: "buy", quantity: 10, price: 100, fee: 0 }),
      event(2, { date: "2026-02-01", kind: "sell", quantity: 5, price: 120, fee: 0 }),
      event(3, { date: "2026-03-01", kind: "split", quantity: 2 }),
      event(4, { date: "2026-04-01", kind: "sell", quantity: 4, price: 60, fee: 0 }),
    ]);
    expect(position.quantity).toBe(6);
    expect(position.realized).toBe(100 + 40);
    expect(position.costBasis).toBe(300);
  });

  it("turns the simple trade ledger into the same replay", () => {
    const events = eventsFromTrades([
      { id: 1, date: "2026-01-01", kind: "buy", quantity: 2, price: 10, fee: 0, note: null },
      { id: 2, date: "2026-02-01", kind: "sell", quantity: 1, price: 15, fee: 0, note: null },
    ]);
    expect(holdingFromEvents(events)).toMatchObject({ quantity: 1, costBasis: 10, realized: 5 });
  });

  it("validates an event body", () => {
    expect(parseHoldingEvent({ date: "2026-01-01", kind: "split", quantity: 2 })).toMatchObject({
      kind: "split",
      quantity: 2,
    });
    expect(
      parseHoldingEvent({ date: "2026-01-01", kind: "dividend", price: 100, taxWithheld: 25 }),
    ).toMatchObject({ kind: "dividend", price: 100, taxWithheld: 25 });
    expect(parseHoldingEvent({ date: "01/01/2026", kind: "buy", quantity: 1, price: 1 })).toContain(
      "date",
    );
    expect(parseHoldingEvent({ date: "2026-01-01", kind: "gift" })).toContain("kind");
    expect(
      parseHoldingEvent({ date: "2026-01-01", kind: "sell", quantity: 0, price: 1 }),
    ).toContain("quantity");
    expect(
      parseHoldingEvent({
        date: "2026-01-01",
        kind: "dividend",
        price: 100,
        taxWithheld: -1,
      }),
    ).toContain("taxWithheld");
  });
});
