/**
 * Portfolio corporate actions: buys, sells, dividends, withholding, splits and reverse splits.
 *
 * A split multiplies the quantity and divides the cost basis, so the portfolio value does not move.
 * A dividend is income net of the tax withheld; withholding never silently disappears. Every event
 * carries its own date and source, which is what the evidence column shows.
 */
import { isCalendarDate } from "./dates";
import type { HoldingTrade } from "./holding-trades";

export type HoldingEventKind = "buy" | "sell" | "dividend" | "split" | "withholding";

export interface HoldingEvent {
  id: number;
  /** YYYY-MM-DD */
  date: string;
  kind: HoldingEventKind;
  /** Units for buy/sell, ratio for split. */
  quantity: number;
  /** Per unit for buy/sell; gross amount for a dividend or a withholding row. */
  price: number;
  fee: number;
  /** Dividend tax withheld in the holding's currency (dividend rows). */
  taxWithheld?: number;
  note?: string | null;
  source?: string | null;
}

export interface HoldingPosition {
  quantity: number;
  costBasis: number;
  realized: number;
  dividendsGross: number;
  dividendTax: number;
  /** Dividends after withholding. */
  dividendsNet: number;
  splits: number;
  /** The ratio of the latest split, 1 when there was none. */
  lastSplitRatio: number;
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Replay the events in date order. Average cost is used for sales, exactly like the trades ledger;
 * a split scales quantity and leaves total cost alone.
 */
export function holdingFromEvents(events: HoldingEvent[]): HoldingPosition {
  let quantity = 0;
  let cost = 0;
  let realized = 0;
  let dividendsGross = 0;
  let dividendTax = 0;
  let splits = 0;
  let lastSplitRatio = 1;
  const ordered = [...events].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  for (const event of ordered) {
    if (event.kind === "buy") {
      quantity += event.quantity;
      cost += event.quantity * event.price + event.fee;
    } else if (event.kind === "sell") {
      const sold = Math.min(event.quantity, quantity);
      const average = quantity > 0 ? cost / quantity : 0;
      realized += sold * event.price - event.fee - sold * average;
      cost -= sold * average;
      quantity -= sold;
    } else if (event.kind === "split") {
      const ratio = event.quantity;
      if (Number.isFinite(ratio) && ratio > 0) {
        quantity *= ratio;
        lastSplitRatio = ratio;
        splits++;
      }
    } else if (event.kind === "dividend") {
      const gross = Math.max(0, event.price);
      const withheld =
        event.taxWithheld != null
          ? Math.max(0, Math.min(gross, event.taxWithheld))
          : Math.max(0, Math.min(gross, event.fee));
      dividendsGross += gross;
      dividendTax += withheld;
    } else if (event.kind === "withholding") {
      dividendTax += Math.max(0, event.price);
    }
  }
  return {
    quantity: round6(quantity),
    costBasis: round6(cost),
    realized: round6(realized),
    dividendsGross: round2(dividendsGross),
    dividendTax: round2(dividendTax),
    dividendsNet: round2(dividendsGross - dividendTax),
    splits,
    lastSplitRatio,
  };
}

/** A split-adjusted cost per unit: the same total cost over the new number of units. */
export function splitAdjustedBasis(
  costBasis: number,
  quantity: number,
  ratio: number,
): { quantity: number; costBasis: number; costPerUnit: number } {
  const baseQuantity = Number.isFinite(quantity) ? quantity : 0;
  const baseCost = Number.isFinite(costBasis) ? costBasis : 0;
  const newQuantity = baseQuantity * (Number.isFinite(ratio) ? Math.max(0, ratio) : 0);
  return {
    quantity: round6(newQuantity),
    costBasis: round6(baseCost),
    costPerUnit: newQuantity > 0 ? round6(baseCost / newQuantity) : 0,
  };
}

/** Total return: price change plus realised sales plus net dividends, in the holding's currency. */
export function totalReturn(
  position: HoldingPosition,
  marketValue: number,
): { unrealized: number; realized: number; dividends: number; total: number } {
  const unrealized = round2(marketValue - position.costBasis);
  const dividends = round2(position.dividendsNet);
  return {
    unrealized,
    realized: round2(position.realized),
    dividends,
    total: round2(unrealized + position.realized + dividends),
  };
}

/** Turn the simple buy/sell ledger into events, so both APIs share one replay. */
export function eventsFromTrades(trades: HoldingTrade[]): HoldingEvent[] {
  return trades.map((trade) => ({
    id: trade.id,
    date: trade.date,
    kind: trade.kind,
    quantity: trade.quantity,
    price: trade.price,
    fee: trade.fee,
    note: trade.note,
  }));
}

/** Validate an event body. Splits use quantity as the ratio; dividends use price as the gross. */
export function parseHoldingEvent(raw: unknown): Omit<HoldingEvent, "id"> | string {
  const body = (raw ?? {}) as Record<string, unknown>;
  const num = (value: unknown) =>
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : NaN;
  if (!isCalendarDate(body.date)) return "date must be YYYY-MM-DD";
  const kind = body.kind;
  if (
    kind !== "buy" &&
    kind !== "sell" &&
    kind !== "dividend" &&
    kind !== "split" &&
    kind !== "withholding"
  )
    return "kind must be buy, sell, dividend, split or withholding";
  const defaultsToOne = kind === "split" || kind === "dividend" || kind === "withholding";
  const quantity = num(body.quantity ?? (defaultsToOne ? 1 : NaN));
  const price = num(body.price ?? 0);
  const fee = body.fee == null || body.fee === "" ? 0 : num(body.fee);
  const taxWithheld =
    body.taxWithheld == null || body.taxWithheld === "" ? undefined : num(body.taxWithheld);
  if (!Number.isFinite(quantity) || quantity <= 0) return "quantity must be positive";
  if (!Number.isFinite(price) || price < 0) return "price must be zero or more";
  if (!Number.isFinite(fee) || fee < 0) return "fee must be zero or more";
  if (taxWithheld != null && (!Number.isFinite(taxWithheld) || taxWithheld < 0))
    return "taxWithheld must be zero or more";
  return {
    date: body.date,
    kind,
    quantity,
    price,
    fee,
    taxWithheld,
    note: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 200) : null,
    source:
      typeof body.source === "string" && body.source.trim()
        ? body.source.trim().slice(0, 120)
        : null,
  };
}
