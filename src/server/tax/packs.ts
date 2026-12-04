import "server-only";

import pack2026 from "@/lib/tax-packs/2026.json";
import pack2027 from "@/lib/tax-packs/2027.json";

interface TaxPackSource {
  label: string;
  url: string;
  checkedAt: string;
}

export interface TaxPackDeadline {
  date: string;
  label: string;
  kind: "vat" | "tax" | "ni" | "other";
}

type TaxPackStatus = "current" | "stale";

export interface YearTaxPack {
  year: number;
  checkedAt: string;
  status: TaxPackStatus;
  vatRate: number;
  vatDueDay: number;
  creditPointValue: number;
  capitalGainsTax: number;
  sources: TaxPackSource[];
  incomeTaxBrackets: { upTo: number | null; rate: number }[];
  nationalInsurance: unknown;
  vatDeadlines: TaxPackDeadline[];
  taxDeadlines: TaxPackDeadline[];
  notes: string[];
}

type StoredTaxPack = Omit<YearTaxPack, "status"> & { status?: TaxPackStatus };

const PACKS: Record<number, StoredTaxPack> = {
  2026: pack2026 as StoredTaxPack,
  2027: pack2027 as StoredTaxPack,
};

const LATEST_YEAR = Math.max(...Object.keys(PACKS).map(Number));

/**
 * Versioned, reviewed figures only. A year without its own pack falls back to the latest reviewed
 * pack with `status: "stale"`, so the app keeps working across a New Year instead of throwing or
 * inventing rates. Add a verified pack to make that year current.
 */
export function getTaxPack(year: number): YearTaxPack {
  const exact = PACKS[year];
  if (exact) return { ...exact, status: exact.status ?? "current" };
  return { ...PACKS[LATEST_YEAR], status: "stale" };
}
