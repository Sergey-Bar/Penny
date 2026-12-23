import "server-only";

import { getDb } from "@/server/db";
import { isISODate } from "@/lib/finance-period";

const round = (value: number) => Math.round(value * 100) / 100;
const isDate = (value: unknown): value is string => isISODate(value);
const numeric = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  return null;
};
const positive = (value: unknown): number | null => {
  const number = numeric(value);
  return number != null && number > 0 ? number : null;
};
const nonNegative = (value: unknown): number | null => {
  const number = numeric(value);
  return number != null && number >= 0 ? number : null;
};

export interface TaxLot {
  id: number;
  assetId: number | null;
  name: string;
  symbol: string | null;
  acquiredAt: string;
  quantity: number;
  soldQuantity: number;
  remainingQuantity: number;
  costIls: number;
  feesIls: number;
  cpiFactor: number;
  notes: string | null;
}

export interface TaxSale {
  id: number;
  lotId: number;
  name: string;
  symbol: string | null;
  soldAt: string;
  quantity: number;
  proceedsIls: number;
  feesIls: number;
  cpiFactor: number;
  withholdingPct: number;
  costIls: number;
  indexedCostIls: number;
  gainIls: number;
  realGainIls: number;
  taxIls: number;
  notes: string | null;
}

export interface TaxDividend {
  id: number;
  name: string;
  paidAt: string;
  grossIls: number;
  taxWithheldIls: number;
  notes: string | null;
}

export interface TaxSummary {
  proceeds: number;
  cost: number;
  indexedCost: number;
  gain: number;
  realGain: number;
  tax: number;
  dividendsGross: number;
  dividendsTax: number;
  lots: number;
  remainingCost: number;
}

interface LotRow {
  id: number;
  assetId: number | null;
  name: string;
  symbol: string | null;
  acquiredAt: string;
  quantity: number;
  costIls: number;
  feesIls: number;
  cpiFactor: number;
  notes: string | null;
  soldQuantity: number;
}

interface SaleRow {
  id: number;
  lotId: number;
  name: string;
  symbol: string | null;
  soldAt: string;
  quantity: number;
  proceedsIls: number;
  feesIls: number;
  cpiFactor: number;
  withholdingPct: number;
  notes: string | null;
  lotQuantity: number;
  lotCostIls: number;
}

function saleOf(row: SaleRow): TaxSale {
  const costIls = round((row.lotCostIls * row.quantity) / row.lotQuantity);
  const indexedCostIls = round(costIls * row.cpiFactor);
  const gainIls = round(row.proceedsIls - row.feesIls - costIls);
  const realGainIls = round(row.proceedsIls - row.feesIls - indexedCostIls);
  const taxIls = round(Math.max(0, gainIls) * (row.withholdingPct / 100));
  return {
    id: row.id,
    lotId: row.lotId,
    name: row.name,
    symbol: row.symbol,
    soldAt: row.soldAt,
    quantity: row.quantity,
    proceedsIls: row.proceedsIls,
    feesIls: row.feesIls,
    cpiFactor: row.cpiFactor,
    withholdingPct: row.withholdingPct,
    costIls,
    indexedCostIls,
    gainIls,
    realGainIls,
    taxIls,
    notes: row.notes,
  };
}

export function listTaxLots(workspaceId: number): TaxLot[] {
  const rows = getDb()
    .prepare(
      `SELECT l.id, l.asset_id AS assetId, l.name, l.symbol, l.acquired_at AS acquiredAt,
              l.quantity, l.cost_ils AS costIls, l.fees_ils AS feesIls, l.cpi_factor AS cpiFactor,
              l.notes, COALESCE(SUM(s.quantity), 0) AS soldQuantity
       FROM tax_lots l LEFT JOIN tax_sales s ON s.lot_id = l.id
       WHERE l.workspace_id = ? GROUP BY l.id ORDER BY l.acquired_at, l.id`,
    )
    .all(workspaceId) as LotRow[];
  return rows.map((row) => ({
    ...row,
    soldQuantity: round(row.soldQuantity),
    remainingQuantity: round(Math.max(0, row.quantity - row.soldQuantity)),
  }));
}

export interface TaxLotInput {
  name?: string;
  symbol?: string | null;
  acquiredAt?: string;
  quantity?: number;
  costIls?: number;
  feesIls?: number;
  cpiFactor?: number;
  assetId?: number | null;
  notes?: string | null;
}

export function createTaxLot(workspaceId: number, input: TaxLotInput): TaxLot | null {
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 120) : "";
  const quantity = positive(input.quantity);
  const costIls = nonNegative(input.costIls);
  const feesIls = input.feesIls == null ? 0 : nonNegative(input.feesIls);
  const cpiFactor = input.cpiFactor == null ? 1 : positive(input.cpiFactor);
  if (!name || !isDate(input.acquiredAt) || quantity == null || costIls == null) return null;
  if (feesIls == null || cpiFactor == null) return null;
  const id = Number(
    getDb()
      .prepare(
        `INSERT INTO tax_lots (workspace_id, asset_id, name, symbol, acquired_at, quantity, cost_ils, fees_ils, cpi_factor, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspaceId,
        Number.isSafeInteger(input.assetId) ? input.assetId : null,
        name,
        typeof input.symbol === "string" && input.symbol.trim()
          ? input.symbol.trim().toUpperCase().slice(0, 20)
          : null,
        input.acquiredAt,
        quantity,
        costIls,
        feesIls,
        cpiFactor,
        typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
      ).lastInsertRowid,
  );
  return listTaxLots(workspaceId).find((lot) => lot.id === id) ?? null;
}

export interface TaxSaleInput {
  name?: string;
  symbol?: string | null;
  soldAt?: string;
  quantity?: number;
  proceedsIls?: number;
  feesIls?: number;
  cpiFactor?: number;
  withholdingPct?: number;
  notes?: string | null;
}

/** FIFO: a sale consumes the oldest open lots of the same name/symbol first. */
export function sellTaxLots(
  workspaceId: number,
  input: TaxSaleInput,
): { sales: TaxSale[]; unallocated: number } | null {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const symbol = typeof input.symbol === "string" ? input.symbol.trim().toUpperCase() : "";
  const quantity = positive(input.quantity);
  const proceedsIls = nonNegative(input.proceedsIls);
  const feesIls = input.feesIls == null ? 0 : nonNegative(input.feesIls);
  const cpiFactor = input.cpiFactor == null ? 1 : positive(input.cpiFactor);
  const withholdingPct = input.withholdingPct == null ? 25 : nonNegative(input.withholdingPct);
  if ((!name && !symbol) || !isDate(input.soldAt) || quantity == null || proceedsIls == null)
    return null;
  if (feesIls == null || cpiFactor == null || withholdingPct == null || withholdingPct > 100)
    return null;

  const lots = listTaxLots(workspaceId).filter(
    (lot) =>
      lot.remainingQuantity > 0 &&
      (symbol ? lot.symbol === symbol : lot.name.toLowerCase() === name.toLowerCase()),
  );
  if (lots.length === 0) return { sales: [], unallocated: quantity };

  let left = quantity;
  const allocations: { lot: TaxLot; quantity: number; proceeds: number; fees: number }[] = [];
  for (const lot of lots) {
    if (left <= 0) break;
    const take = Math.min(left, lot.remainingQuantity);
    allocations.push({
      lot,
      quantity: take,
      proceeds: round((proceedsIls * take) / quantity),
      fees: round((feesIls * take) / quantity),
    });
    left = round(left - take);
  }
  const db = getDb();
  const saleIds: number[] = [];
  db.transaction(() => {
    const insert = db.prepare(
      `INSERT INTO tax_sales (workspace_id, lot_id, sold_at, quantity, proceeds_ils, fees_ils, cpi_factor, withholding_pct, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const allocation of allocations) {
      const inserted = insert.run(
        workspaceId,
        allocation.lot.id,
        input.soldAt,
        allocation.quantity,
        allocation.proceeds,
        allocation.fees,
        cpiFactor,
        withholdingPct,
        typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
      );
      saleIds.push(Number(inserted.lastInsertRowid));
    }
  })();
  const ids = new Set(saleIds);
  const sales = listTaxSales(workspaceId).filter((sale) => ids.has(sale.id));
  return { sales, unallocated: left };
}

export function listTaxSales(workspaceId: number): TaxSale[] {
  return (
    getDb()
      .prepare(
        `SELECT s.id, s.lot_id AS lotId, l.name, l.symbol, s.sold_at AS soldAt, s.quantity,
                s.proceeds_ils AS proceedsIls, s.fees_ils AS feesIls, s.cpi_factor AS cpiFactor,
                s.withholding_pct AS withholdingPct, s.notes,
                l.quantity AS lotQuantity, l.cost_ils AS lotCostIls
         FROM tax_sales s JOIN tax_lots l ON l.id = s.lot_id
         WHERE s.workspace_id = ? ORDER BY s.sold_at DESC, s.id DESC`,
      )
      .all(workspaceId) as SaleRow[]
  ).map(saleOf);
}

export function listTaxDividends(workspaceId: number): TaxDividend[] {
  return getDb()
    .prepare(
      `SELECT id, name, paid_at AS paidAt, gross_ils AS grossIls,
              tax_withheld_ils AS taxWithheldIls, notes
       FROM tax_dividends WHERE workspace_id = ? ORDER BY paid_at DESC, id DESC`,
    )
    .all(workspaceId) as TaxDividend[];
}

export function createTaxDividend(
  workspaceId: number,
  input: {
    name?: string;
    paidAt?: string;
    grossIls?: number;
    taxWithheldIls?: number;
    notes?: string;
  },
): TaxDividend | null {
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 120) : "";
  const grossIls = nonNegative(input.grossIls);
  const taxWithheldIls = input.taxWithheldIls == null ? 0 : nonNegative(input.taxWithheldIls);
  if (!name || !isDate(input.paidAt) || grossIls == null || taxWithheldIls == null) return null;
  const id = Number(
    getDb()
      .prepare(
        `INSERT INTO tax_dividends (workspace_id, name, paid_at, gross_ils, tax_withheld_ils, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspaceId,
        name,
        input.paidAt,
        grossIls,
        Math.min(taxWithheldIls, grossIls),
        typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
      ).lastInsertRowid,
  );
  return listTaxDividends(workspaceId).find((row) => row.id === id) ?? null;
}

export function taxSummary(workspaceId: number): TaxSummary {
  const sales = listTaxSales(workspaceId);
  const lots = listTaxLots(workspaceId);
  const dividends = listTaxDividends(workspaceId);
  const sum = (values: number[]) => round(values.reduce((total, value) => total + value, 0));
  return {
    proceeds: sum(sales.map((sale) => sale.proceedsIls)),
    cost: sum(sales.map((sale) => sale.costIls)),
    indexedCost: sum(sales.map((sale) => sale.indexedCostIls)),
    gain: sum(sales.map((sale) => sale.gainIls)),
    realGain: sum(sales.map((sale) => sale.realGainIls)),
    tax: sum(sales.map((sale) => sale.taxIls)),
    dividendsGross: sum(dividends.map((row) => row.grossIls)),
    dividendsTax: sum(dividends.map((row) => row.taxWithheldIls)),
    lots: lots.length,
    remainingCost: sum(
      lots.map((lot) => round((lot.costIls * lot.remainingQuantity) / lot.quantity)),
    ),
  };
}
