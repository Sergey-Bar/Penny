import { parseMoneyToMinor } from "./money-contract";

export const SHEKEL_CODES = ["ILS", "NIS", "₪", "שח", 'ש"ח', "ש״ח", "שקל", "שקלים"];

type TotalRow = {
  chargedAmount: number;
  chargedCurrency?: string | null;
  originalCurrency?: string | null;
  kind: string;
  isExcluded?: boolean;
  status?: string;
  businessSharePct?: number;
  allocations?: { amount: number }[];
};

function billedCurrency(row: TotalRow) {
  const clean = (s?: string | null) =>
    s?.replace(/^[\s\u200e\u200f]+|[\s\u200e\u200f]+$/gu, "").toUpperCase();
  const code = clean(row.chargedCurrency) || clean(row.originalCurrency) || "";
  if (SHEKEL_CODES.includes(code)) return "ILS";
  if (code === "US$") return "USD";
  if (code === "€") return "EUR";
  return /^[A-Z]{3}$/.test(code) && code !== "XXX" ? code : null;
}

// Match category_transactions: round the household share of each allocation separately.
function personalMinor(row: TotalRow) {
  const share = 100n - BigInt(row.businessSharePct ?? 0);
  if (share < 0n || share > 100n) throw Error("Invalid share");
  const minor = (value: number) => BigInt(parseMoneyToMinor(String(value)));
  const part = (n: bigint) => (((n < 0n ? -n : n) * share + 50n) / 100n) * (n < 0n ? -1n : 1n);
  const charged = minor(row.chargedAmount);
  if (row.kind !== "expense" || !row.allocations?.length) return part(charged);
  const parts = row.allocations.map((allocation) => -minor(allocation.amount));
  if (parts.reduce((sum, n) => sum + n, 0n) !== charged) throw Error("Inconsistent split");
  return parts.reduce((sum, n) => sum + part(n), 0n);
}

export function transactionTotals(rows: TotalRow[]) {
  const units = new Map<string, { income: bigint; expense: bigint }>();
  let skipped = 0;
  let pending = 0;
  for (const row of rows) {
    const currency = billedCurrency(row);
    if (row.isExcluded || (row.kind !== "income" && row.kind !== "expense") || !currency) {
      skipped++;
      continue;
    }
    const entry = units.get(currency) ?? { income: 0n, expense: 0n };
    try {
      entry[row.kind] += personalMinor(row);
    } catch {
      skipped++;
      continue;
    }
    units.set(currency, entry);
    if (row.status === "pending") pending++;
  }
  return {
    skipped,
    pending,
    amounts: Array.from(units, ([currency, { income, expense }]) => ({
      currency,
      income,
      expense,
      net: income + expense,
    })).sort((a, b) => a.currency.localeCompare(b.currency)),
  };
}
