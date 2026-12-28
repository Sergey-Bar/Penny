/** Official-source-only property comparables. No official source, date or region = no range. */
export interface PropertyComparable {
  source: string;
  official: true;
  sourceUrl: string;
  date: string;
  region: string;
  price: number;
  areaSqm: number;
  rooms?: number | null;
}

export interface ComparableRange {
  count: number;
  minPricePerSqm: number;
  maxPricePerSqm: number;
  medianPricePerSqm: number;
  currency: "ILS";
  sources: { source: string; url: string; date: string }[];
  region: string;
  dateFrom: string;
  dateTo: string;
  label: "official_comparable_range";
}

export function validateComparable(input: unknown): PropertyComparable | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const source = typeof raw.source === "string" ? raw.source.trim().slice(0, 120) : "";
  const sourceUrl = typeof raw.sourceUrl === "string" ? raw.sourceUrl.trim() : "";
  const date = typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : "";
  const region = typeof raw.region === "string" ? raw.region.trim().slice(0, 120) : "";
  const price = Number(raw.price);
  const areaSqm = Number(raw.areaSqm);
  if (raw.official !== true || !source || !date || !region) return null;
  if (!/^https?:\/\//i.test(sourceUrl)) return null;
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(areaSqm) || areaSqm <= 0)
    return null;
  const rooms = raw.rooms == null ? null : Number(raw.rooms);
  if (rooms != null && (!Number.isFinite(rooms) || rooms < 0)) return null;
  return { source, official: true, sourceUrl, date, region, price, areaSqm, rooms };
}

/** Summarizes official comparables into a labeled range; rejects any non-official row. */
export function summarizeComparables(input: unknown[]): ComparableRange | null {
  const rows: PropertyComparable[] = [];
  for (const item of input) {
    const row = validateComparable(item);
    if (!row) return null;
    rows.push(row);
  }
  if (rows.length === 0) return null;
  const sorted = rows
    .map((row) => ({ row, perSqm: row.price / row.areaSqm }))
    .sort((a, b) => a.perSqm - b.perSqm);
  const dates = rows.map((row) => row.date).sort();
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? sorted[mid].perSqm
      : (sorted[mid - 1].perSqm + sorted[mid].perSqm) / 2;
  return {
    count: rows.length,
    minPricePerSqm: Math.round(sorted[0].perSqm),
    maxPricePerSqm: Math.round(sorted[sorted.length - 1].perSqm),
    medianPricePerSqm: Math.round(median),
    currency: "ILS",
    sources: rows.map((row) => ({ source: row.source, url: row.sourceUrl, date: row.date })),
    region: rows[0].region,
    dateFrom: dates[0],
    dateTo: dates[dates.length - 1],
    label: "official_comparable_range",
  };
}
