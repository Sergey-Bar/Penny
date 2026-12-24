import { isISODate } from "@penny/core/dates";

/**
 * Alternative assets: a taxonomy with a valuation method, liquidity, currency and the data the
 * screen asks for. Crypto and metals already exist as currencies; this module covers the rest of
 * the portfolio (real estate, private equity, venture, collectibles, commodities, hedge funds).
 */

export type AlternativeKind =
  | "real_estate"
  | "reit"
  | "private_equity"
  | "venture"
  | "hedge_fund"
  | "private_debt"
  | "commodity"
  | "collectible"
  | "crypto"
  | "metal"
  | "other";

export interface AlternativeType {
  kind: AlternativeKind;
  label: string;
  /** How the value is established. */
  valuation: "market" | "appraisal" | "nav" | "cost" | "manual";
  /** When it can be sold. */
  liquidity: "daily" | "monthly" | "quarterly" | "locked" | "illiquid";
  /** The fields the add form asks for. */
  fields: string[];
  /** Whether Penny can price it automatically from a public source. */
  autoPrice: boolean;
  note: string;
}

export const ALTERNATIVE_TYPES: AlternativeType[] = [
  {
    kind: "real_estate",
    label: "Real estate",
    valuation: "appraisal",
    liquidity: "illiquid",
    fields: ["address", "purchasePrice", "purchaseDate", "rentMonthly", "mortgageBalance"],
    autoPrice: false,
    note: "Value from an appraisal or the official betterment calculation; not a market quote.",
  },
  {
    kind: "reit",
    label: "REIT",
    valuation: "market",
    liquidity: "daily",
    fields: ["symbol", "units", "costBasis"],
    autoPrice: true,
    note: "A traded REIT is priced like a stock.",
  },
  {
    kind: "private_equity",
    label: "Private equity",
    valuation: "nav",
    liquidity: "locked",
    fields: ["fund", "commitment", "paidIn", "nav", "asOf", "lockup"],
    autoPrice: false,
    note: "The fund's NAV is the only value; it may lag by a quarter.",
  },
  {
    kind: "venture",
    label: "Venture / startup shares",
    valuation: "manual",
    liquidity: "illiquid",
    fields: ["company", "shares", "roundPrice", "lastRoundDate", "dilution"],
    autoPrice: false,
    note: "A last round is not a market; mark it manually and date it.",
  },
  {
    kind: "hedge_fund",
    label: "Hedge fund",
    valuation: "nav",
    liquidity: "quarterly",
    fields: ["fund", "nav", "asOf", "redemptionNotice"],
    autoPrice: false,
    note: "NAV with redemption terms; check the notice period.",
  },
  {
    kind: "private_debt",
    label: "Private credit",
    valuation: "nav",
    liquidity: "locked",
    fields: ["borrower", "principal", "rate", "maturity", "security"],
    autoPrice: false,
    note: "Principal, rate and maturity; the value is the outstanding principal.",
  },
  {
    kind: "commodity",
    label: "Commodity",
    valuation: "market",
    liquidity: "daily",
    fields: ["symbol", "units", "unit", "costBasis"],
    autoPrice: true,
    note: "Traded commodities are priced from the market; physical stock is manual.",
  },
  {
    kind: "collectible",
    label: "Collectible",
    valuation: "manual",
    liquidity: "illiquid",
    fields: ["item", "purchasePrice", "purchaseDate", "insuranceValue", "appraisalDate"],
    autoPrice: false,
    note: "An insurance appraisal, not a promise of a sale price.",
  },
  {
    kind: "crypto",
    label: "Crypto",
    valuation: "market",
    liquidity: "daily",
    fields: ["symbol", "units", "wallet"],
    autoPrice: true,
    note: "A public price exists; the wallet stays local.",
  },
  {
    kind: "metal",
    label: "Gold and metals",
    valuation: "market",
    liquidity: "daily",
    fields: ["metal", "grams", "purity", "storage"],
    autoPrice: true,
    note: "Priced per gram from the market; storage is a note, not a value.",
  },
  {
    kind: "other",
    label: "Other",
    valuation: "manual",
    liquidity: "illiquid",
    fields: ["name", "value", "asOf", "note"],
    autoPrice: false,
    note: "Manual value with a date; the screen asks for an update every quarter.",
  },
];

export function alternativeType(kind: string): AlternativeType | null {
  return ALTERNATIVE_TYPES.find((type) => type.kind === kind) ?? null;
}

/** The alternative share of the portfolio, and the share that is hard to sell. */
export function alternativeShare(
  holdings: { kind: AlternativeKind | string; valueIls: number | null }[],
): { total: number; alternatives: number; alternativePct: number; illiquidPct: number } {
  let total = 0;
  let alternatives = 0;
  let illiquid = 0;
  for (const holding of holdings) {
    const value = Number.isFinite(holding.valueIls) ? Math.max(0, holding.valueIls as number) : 0;
    total += value;
    const type = alternativeType(holding.kind);
    if (!type) continue;
    alternatives += value;
    if (type.liquidity === "locked" || type.liquidity === "illiquid") illiquid += value;
  }
  const round2 = (value: number) => Math.round(value * 100) / 100;
  return {
    total: round2(total),
    alternatives: round2(alternatives),
    alternativePct: total > 0 ? round2((alternatives / total) * 100) : 0,
    illiquidPct: total > 0 ? round2((illiquid / total) * 100) : 0,
  };
}

const DATE_FIELDS = new Set(["asOf", "purchaseDate", "lastRoundDate", "appraisalDate"]);

/** The required fields for one alternative type, checked before it is saved. */
export function validateAlternative(
  kind: string,
  values: Record<string, unknown>,
): { ok: true; missing: [] } | { ok: false; missing: string[] } {
  const type = alternativeType(kind);
  if (!type) return { ok: false, missing: ["kind"] };
  const missing = type.fields.filter((field) => {
    const value = values[field];
    if (DATE_FIELDS.has(field)) return !isISODate(value);
    return (
      value == null ||
      value === "" ||
      typeof value === "boolean" ||
      (typeof value === "number" && !Number.isFinite(value))
    );
  });
  return missing.length === 0 ? { ok: true, missing: [] } : { ok: false, missing };
}

/** A quarterly refresh line: which alternatives have not been valued recently. */
export function staleAlternatives(
  holdings: { name: string; kind: string; asOf: string | null }[],
  today: string,
  days = 90,
): { name: string; kind: string; asOf: string | null; daysOld: number | null }[] {
  return holdings
    .filter(
      (holding) =>
        alternativeType(holding.kind) && alternativeType(holding.kind)?.autoPrice === false,
    )
    .map((holding) => {
      const asOf = isISODate(holding.asOf) ? holding.asOf : null;
      return {
        ...holding,
        asOf,
        daysOld: asOf ? dayDiff(asOf, today) : null,
      };
    })
    .filter((holding) => holding.daysOld == null || holding.daysOld >= days)
    .sort((a, b) => (b.daysOld ?? Infinity) - (a.daysOld ?? Infinity));
}

function dayDiff(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) /
      86_400_000,
  );
}
