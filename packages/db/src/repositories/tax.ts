import { isISODate } from "@penny/core/dates";
import { withWorkspace, type SqlClient } from "../client";

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

export type BusinessMode = "osek_patur" | "osek_murshe" | "company";
export type VatFrequency = "monthly" | "bi_monthly";

export interface BusinessProfile {
  mode: BusinessMode;
  vatRegistered: boolean;
  vatFrequency: VatFrequency;
  pricesIncludeVat: boolean;
  taxReservePct: number;
  fiscalYear: number;
}

export interface BusinessMonth {
  month: string;
  expenses: number;
  income: number;
  net: number;
}

export interface BusinessCategory {
  categoryId: number;
  name: string;
  color: string | null;
  expenses: number;
  count: number;
}

export interface BusinessMerchant {
  merchant: string;
  expenses: number;
  count: number;
}

export interface BusinessRow {
  date: string;
  description: string;
  account: string;
  category: string;
  charged: number;
  business: number;
  pct: number;
  kind: "expense" | "income";
}

export interface BusinessReport {
  from: string;
  to: string;
  expenses: number;
  income: number;
  net: number;
  businessTransactions: number;
  months: BusinessMonth[];
  categories: BusinessCategory[];
  merchants: BusinessMerchant[];
  rows: BusinessRow[];
}

export interface BusinessDocument {
  id: number;
  name: string;
  kind: string;
  status: string;
  createdAt: string;
}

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

export interface TaxDividendInput {
  name?: string;
  paidAt?: string;
  grossIls?: number;
  taxWithheldIls?: number;
  notes?: string;
}

const round = (value: number) => Math.round(value * 100) / 100;
const isDate = isISODate;
const strictNumber = (raw: unknown): number | null => {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "string" && raw.trim() !== "") {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};
const positive = (value: unknown): number | null => {
  const number = strictNumber(value);
  return number != null && number > 0 ? number : null;
};
const nonNegative = (value: unknown): number | null => {
  const number = strictNumber(value);
  return number != null && number >= 0 ? number : null;
};

const MODES: BusinessMode[] = ["osek_patur", "osek_murshe", "company"];
const FREQUENCIES: VatFrequency[] = ["monthly", "bi_monthly"];

function emptyBusinessProfile(): BusinessProfile {
  return {
    mode: "osek_patur",
    vatRegistered: false,
    vatFrequency: "monthly",
    pricesIncludeVat: false,
    taxReservePct: 0,
    fiscalYear: new Date().getFullYear(),
  };
}

export function parseBusinessProfile(raw: unknown): BusinessProfile {
  const empty = emptyBusinessProfile();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return empty;
  const value = raw as Record<string, unknown>;
  const mode = MODES.includes(value.mode as BusinessMode)
    ? (value.mode as BusinessMode)
    : empty.mode;
  const vatFrequency = FREQUENCIES.includes(value.vatFrequency as VatFrequency)
    ? (value.vatFrequency as VatFrequency)
    : "monthly";
  const reserve = toNumber(value.taxReservePct);
  const year = toNumber(value.fiscalYear);
  return {
    mode,
    vatRegistered: value.vatRegistered === true,
    vatFrequency,
    pricesIncludeVat: value.pricesIncludeVat === true,
    taxReservePct: Number.isFinite(reserve) ? Math.max(0, Math.min(100, reserve)) : 0,
    fiscalYear: Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : empty.fiscalYear,
  };
}

async function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, $3, $4, $5, $6)`,
    [
      workspaceId,
      action,
      entityType,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

async function readWorkspaceSetting(
  tx: SqlClient,
  workspaceId: string,
  key: string,
): Promise<string | null> {
  const row = await tx.get<{ value: string }>(
    "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = $2",
    [workspaceId, key],
  );
  return row?.value ?? null;
}

async function writeWorkspaceSetting(
  tx: SqlClient,
  workspaceId: string,
  key: string,
  value: string,
): Promise<void> {
  await tx.query(
    `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (workspace_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [workspaceId, key, value],
  );
}

export async function getBusinessProfile(
  client: SqlClient,
  workspaceId: string,
): Promise<BusinessProfile> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const raw = await readWorkspaceSetting(tx, workspaceId, "business_profile");
    if (!raw) return emptyBusinessProfile();
    try {
      return parseBusinessProfile(JSON.parse(raw));
    } catch {
      return emptyBusinessProfile();
    }
  });
}

export async function isBusinessModeOn(client: SqlClient, workspaceId: string): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    return (await readWorkspaceSetting(tx, workspaceId, "business_mode")) === "true";
  });
}

export async function setBusinessProfile(
  client: SqlClient,
  workspaceId: string,
  input: Partial<BusinessProfile>,
): Promise<BusinessProfile> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const raw = await readWorkspaceSetting(tx, workspaceId, "business_profile");
    let current = emptyBusinessProfile();
    if (raw) {
      try {
        current = parseBusinessProfile(JSON.parse(raw));
      } catch {
        current = emptyBusinessProfile();
      }
    }
    const next = parseBusinessProfile({ ...current, ...input });
    await writeWorkspaceSetting(tx, workspaceId, "business_profile", JSON.stringify(next));
    await audit(tx, workspaceId, "business.profile.update", "business", "profile", current, next);
    return next;
  });
}

/** Enabling business mode is separate from filling the profile. */
export async function setBusinessMode(
  client: SqlClient,
  workspaceId: string,
  on: boolean,
): Promise<void> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await readWorkspaceSetting(tx, workspaceId, "business_mode");
    await writeWorkspaceSetting(tx, workspaceId, "business_mode", on ? "true" : "false");
    await writeWorkspaceSetting(tx, workspaceId, "flag_business_mode", on ? "true" : "false");
    await audit(tx, workspaceId, "business.mode.update", "business", "mode", before, on);
  });
}

interface ReportQuery {
  base: string;
  expenseShare: string;
  incomeShare: string;
}

const REPORT_SQL: ReportQuery = {
  base: `FROM category_transactions t
LEFT JOIN transactions tx ON tx.id = t.id
LEFT JOIN categories c ON c.id = t.category_id
WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date
  AND t.status = 'completed' AND NOT t.is_excluded
  AND tx.deleted_at IS NULL
  AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'
  AND t.charged_amount != t.personal_amount`,
  expenseShare:
    "SUM(CASE WHEN t.kind = 'expense' THEN -(t.charged_amount - t.personal_amount) ELSE 0 END)",
  incomeShare:
    "SUM(CASE WHEN t.kind = 'income' THEN t.charged_amount - t.personal_amount ELSE 0 END)",
};

/** The business side of the ledger for a period, so business spending has a report behind the field. */
export async function getBusinessReport(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<BusinessReport> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const totals = await tx.get<{
      expenses: string | null;
      income: string | null;
      businessTransactions: string;
    }>(
      `SELECT ${REPORT_SQL.expenseShare} AS expenses, ${REPORT_SQL.incomeShare} AS income,
              COUNT(DISTINCT t.id)::text AS "businessTransactions"
       ${REPORT_SQL.base}`,
      [workspaceId, from, to],
    );
    const expenses = round(toNumber(totals?.expenses ?? 0));
    const income = round(toNumber(totals?.income ?? 0));
    const businessTransactions = toNumber(totals?.businessTransactions ?? 0);

    const monthRows = await tx.all<{
      month: string;
      expenses: string | null;
      income: string | null;
    }>(
      `SELECT to_char(t.date, 'YYYY-MM') AS month, ${REPORT_SQL.expenseShare} AS expenses,
              ${REPORT_SQL.incomeShare} AS income
       ${REPORT_SQL.base}
       GROUP BY month ORDER BY month ASC`,
      [workspaceId, from, to],
    );

    const categoryRows = await tx.all<{
      categoryId: string;
      name: string;
      color: string | null;
      expenses: string | null;
      count: string;
    }>(
      `SELECT COALESCE(t.category_id, 0)::text AS "categoryId", COALESCE(c.name, '') AS name,
              c.color AS color, ${REPORT_SQL.expenseShare} AS expenses,
              COUNT(DISTINCT t.id)::text AS count
       ${REPORT_SQL.base}
       GROUP BY t.category_id, c.name, c.color
       ORDER BY expenses DESC`,
      [workspaceId, from, to],
    );

    const merchantRows = await tx.all<{
      merchant: string;
      expenses: string | null;
      count: string;
    }>(
      `SELECT t.description AS merchant, ${REPORT_SQL.expenseShare} AS expenses,
              COUNT(DISTINCT t.id)::text AS count
       ${REPORT_SQL.base} AND t.kind = 'expense'
       GROUP BY t.description ORDER BY expenses DESC LIMIT 10`,
      [workspaceId, from, to],
    );

    const rowData = await tx.all<{
      date: string;
      description: string;
      account: string;
      category: string;
      charged: string;
      business: string;
      kind: "expense" | "income";
    }>(
      `SELECT t.date::date::text AS date, t.description, t.account_number AS account,
              COALESCE(c.name, '') AS category, t.charged_amount::text AS charged,
              ROUND(t.charged_amount - t.personal_amount, 2)::text AS business, t.kind
       ${REPORT_SQL.base}
       ORDER BY t.date DESC, t.id DESC LIMIT 5000`,
      [workspaceId, from, to],
    );

    return {
      from,
      to,
      expenses,
      income,
      net: round(income - expenses),
      businessTransactions,
      months: monthRows.map((m) => {
        const monthExpenses = round(toNumber(m.expenses ?? 0));
        const monthIncome = round(toNumber(m.income ?? 0));
        return {
          month: m.month,
          expenses: monthExpenses,
          income: monthIncome,
          net: round(monthIncome - monthExpenses),
        };
      }),
      categories: categoryRows.map((c) => ({
        categoryId: toNumber(c.categoryId),
        name: c.name,
        color: c.color,
        expenses: round(toNumber(c.expenses ?? 0)),
        count: toNumber(c.count),
      })),
      merchants: merchantRows.map((m) => ({
        merchant: m.merchant,
        expenses: round(toNumber(m.expenses ?? 0)),
        count: toNumber(m.count),
      })),
      rows: rowData.map((r) => {
        const charged = round(toNumber(r.charged));
        const business = round(toNumber(r.business));
        return {
          ...r,
          charged,
          business,
          pct: charged === 0 ? 0 : Math.round((business / charged) * 100),
        };
      }),
    };
  });
}

export async function listVatDeductibleCategories(
  client: SqlClient,
  workspaceId: string,
): Promise<string[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ name: string }>(
      "SELECT name FROM categories WHERE workspace_id = $1 AND kind = 'expense' AND vat_deductible",
      [workspaceId],
    );
    return rows.map((row) => row.name.toLowerCase());
  });
}

export async function listBusinessDocuments(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<BusinessDocument[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      name: string;
      kind: string;
      status: string;
      createdAt: string;
    }>(
      `SELECT id::text AS id, original_name AS name, kind, status,
              to_char(created_at, 'YYYY-MM-DD HH24:MI:SS') AS "createdAt"
         FROM document_inbox
        WHERE workspace_id = $1 AND created_at::date >= $2::date AND created_at::date <= $3::date
        ORDER BY created_at DESC`,
      [workspaceId, from, to],
    );
    return rows.map((row) => ({ ...row, id: toNumber(row.id) }));
  });
}

interface LotRow {
  id: string;
  assetId: string | null;
  name: string;
  symbol: string | null;
  acquiredAt: string;
  quantity: string;
  soldQuantity: string;
  costIls: string;
  feesIls: string;
  cpiFactor: string;
  notes: string | null;
}

interface SaleRow {
  id: string;
  lotId: string;
  name: string;
  symbol: string | null;
  soldAt: string;
  quantity: string;
  proceedsIls: string;
  feesIls: string;
  cpiFactor: string;
  withholdingPct: string;
  notes: string | null;
  lotQuantity: string;
  lotCostIls: string;
}

const lotOf = (row: LotRow): TaxLot => {
  const quantity = toNumber(row.quantity);
  const soldQuantity = round(toNumber(row.soldQuantity));
  return {
    id: toNumber(row.id),
    assetId: row.assetId == null ? null : toNumber(row.assetId),
    name: row.name,
    symbol: row.symbol,
    acquiredAt: row.acquiredAt,
    quantity,
    soldQuantity,
    remainingQuantity: round(Math.max(0, quantity - soldQuantity)),
    costIls: toNumber(row.costIls),
    feesIls: toNumber(row.feesIls),
    cpiFactor: toNumber(row.cpiFactor),
    notes: row.notes,
  };
};

const saleOf = (row: SaleRow): TaxSale => {
  const quantity = toNumber(row.quantity);
  const lotQuantity = toNumber(row.lotQuantity);
  const proceedsIls = toNumber(row.proceedsIls);
  const feesIls = toNumber(row.feesIls);
  const cpiFactor = toNumber(row.cpiFactor);
  const withholdingPct = toNumber(row.withholdingPct);
  const costIls = round((toNumber(row.lotCostIls) * quantity) / lotQuantity);
  const indexedCostIls = round(costIls * cpiFactor);
  const gainIls = round(proceedsIls - feesIls - costIls);
  const realGainIls = round(proceedsIls - feesIls - indexedCostIls);
  return {
    id: toNumber(row.id),
    lotId: toNumber(row.lotId),
    name: row.name,
    symbol: row.symbol,
    soldAt: row.soldAt,
    quantity,
    proceedsIls,
    feesIls,
    cpiFactor,
    withholdingPct,
    costIls,
    indexedCostIls,
    gainIls,
    realGainIls,
    taxIls: round(Math.max(0, gainIls) * (withholdingPct / 100)),
    notes: row.notes,
  };
};

const LOT_SELECT = `SELECT l.id::text AS id, l.asset_id::text AS "assetId", l.name, l.symbol,
  l.acquired_at::date::text AS "acquiredAt", l.quantity::text AS quantity,
  l.cost_ils::text AS "costIls", l.fees_ils::text AS "feesIls",
  l.cpi_factor::text AS "cpiFactor", l.notes,
  COALESCE(SUM(s.quantity), 0)::text AS "soldQuantity"
  FROM tax_lots l LEFT JOIN tax_sales s ON s.lot_id = l.id AND s.workspace_id = l.workspace_id`;

async function listTaxLotsIn(tx: SqlClient, workspaceId: string): Promise<TaxLot[]> {
  const rows = await tx.all<LotRow>(
    `${LOT_SELECT}
     WHERE l.workspace_id = $1 GROUP BY l.id ORDER BY l.acquired_at, l.id`,
    [workspaceId],
  );
  return rows.map(lotOf);
}

export async function listTaxLots(client: SqlClient, workspaceId: string): Promise<TaxLot[]> {
  return withWorkspace(client, workspaceId, (tx) => listTaxLotsIn(tx, workspaceId));
}

export async function createTaxLot(
  client: SqlClient,
  workspaceId: string,
  input: TaxLotInput,
): Promise<TaxLot | null> {
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 120) : "";
  const acquiredAt = input.acquiredAt;
  const quantity = positive(input.quantity);
  const costIls = nonNegative(input.costIls);
  const feesIls = input.feesIls == null ? 0 : nonNegative(input.feesIls);
  const cpiFactor = input.cpiFactor == null ? 1 : positive(input.cpiFactor);
  if (!name || !isDate(acquiredAt) || quantity == null || costIls == null) return null;
  if (feesIls == null || cpiFactor == null) return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    const symbol =
      typeof input.symbol === "string" && input.symbol.trim()
        ? input.symbol.trim().toUpperCase().slice(0, 20)
        : null;
    const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null;
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO tax_lots
         (workspace_id, asset_id, name, symbol, acquired_at, quantity, cost_ils, fees_ils, cpi_factor, notes)
       VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10) RETURNING id::text AS id`,
      [
        workspaceId,
        typeof input.assetId === "number" && Number.isSafeInteger(input.assetId)
          ? input.assetId
          : null,
        name,
        symbol,
        acquiredAt,
        quantity,
        costIls,
        feesIls,
        cpiFactor,
        notes,
      ],
    );
    if (!inserted) return null;
    const lot = (await listTaxLotsIn(tx, workspaceId)).find(
      (row) => row.id === toNumber(inserted.id),
    );
    if (!lot) return null;
    await audit(tx, workspaceId, "tax.lot.create", "tax_lots", lot.id, null, lot);
    return lot;
  });
}

interface SaleQueryRow extends SaleRow {
  lotId: string;
  lotQuantity: string;
  lotCostIls: string;
}

async function listTaxSalesIn(tx: SqlClient, workspaceId: string): Promise<TaxSale[]> {
  const rows = await tx.all<SaleQueryRow>(
    `SELECT s.id::text AS id, s.lot_id::text AS "lotId", l.name, l.symbol,
            s.sold_at::date::text AS "soldAt", s.quantity::text AS quantity,
            s.proceeds_ils::text AS "proceedsIls", s.fees_ils::text AS "feesIls",
            s.cpi_factor::text AS "cpiFactor", s.withholding_pct::text AS "withholdingPct",
            s.notes, l.quantity::text AS "lotQuantity", l.cost_ils::text AS "lotCostIls"
     FROM tax_sales s JOIN tax_lots l ON l.id = s.lot_id AND l.workspace_id = s.workspace_id
     WHERE s.workspace_id = $1 ORDER BY s.sold_at DESC, s.id DESC`,
    [workspaceId],
  );
  return rows.map(saleOf);
}

export async function listTaxSales(client: SqlClient, workspaceId: string): Promise<TaxSale[]> {
  return withWorkspace(client, workspaceId, (tx) => listTaxSalesIn(tx, workspaceId));
}

async function listTaxDividendsIn(tx: SqlClient, workspaceId: string): Promise<TaxDividend[]> {
  const rows = await tx.all<{
    id: string;
    name: string;
    paidAt: string;
    grossIls: string;
    taxWithheldIls: string;
    notes: string | null;
  }>(
    `SELECT id::text AS id, name, paid_at::date::text AS "paidAt",
            gross_ils::text AS "grossIls", tax_withheld_ils::text AS "taxWithheldIls", notes
     FROM tax_dividends WHERE workspace_id = $1 ORDER BY paid_at DESC, id DESC`,
    [workspaceId],
  );
  return rows.map((row) => ({
    id: toNumber(row.id),
    name: row.name,
    paidAt: row.paidAt,
    grossIls: toNumber(row.grossIls),
    taxWithheldIls: toNumber(row.taxWithheldIls),
    notes: row.notes,
  }));
}

export async function listTaxDividends(
  client: SqlClient,
  workspaceId: string,
): Promise<TaxDividend[]> {
  return withWorkspace(client, workspaceId, (tx) => listTaxDividendsIn(tx, workspaceId));
}

/** FIFO: a sale consumes the oldest open lots of the same name/symbol first. */
export async function sellTaxLots(
  client: SqlClient,
  workspaceId: string,
  input: TaxSaleInput,
): Promise<{ sales: TaxSale[]; unallocated: number } | null> {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const symbol = typeof input.symbol === "string" ? input.symbol.trim().toUpperCase() : "";
  const soldAt = input.soldAt;
  const quantity = positive(input.quantity);
  const proceedsIls = nonNegative(input.proceedsIls);
  const feesIls = input.feesIls == null ? 0 : nonNegative(input.feesIls);
  const cpiFactor = input.cpiFactor == null ? 1 : positive(input.cpiFactor);
  const withholdingPct = input.withholdingPct == null ? 25 : nonNegative(input.withholdingPct);
  if ((!name && !symbol) || !isDate(soldAt) || quantity == null || proceedsIls == null) return null;
  if (feesIls == null || cpiFactor == null || withholdingPct == null || withholdingPct > 100)
    return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    const lots = (await listTaxLotsIn(tx, workspaceId)).filter(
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
    const saleIds: number[] = [];
    const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null;
    for (const allocation of allocations) {
      const inserted = await tx.get<{ id: string }>(
        `INSERT INTO tax_sales
           (workspace_id, lot_id, sold_at, quantity, proceeds_ils, fees_ils, cpi_factor, withholding_pct, notes)
         VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9) RETURNING id::text AS id`,
        [
          workspaceId,
          allocation.lot.id,
          soldAt,
          allocation.quantity,
          allocation.proceeds,
          allocation.fees,
          cpiFactor,
          withholdingPct,
          notes,
        ],
      );
      if (inserted) saleIds.push(toNumber(inserted.id));
    }
    const ids = new Set(saleIds);
    const sales = (await listTaxSalesIn(tx, workspaceId)).filter((sale) => ids.has(sale.id));
    for (const sale of sales) {
      await audit(tx, workspaceId, "tax.sale.create", "tax_sales", sale.id, null, sale);
    }
    return { sales, unallocated: left };
  });
}

export async function createTaxDividend(
  client: SqlClient,
  workspaceId: string,
  input: TaxDividendInput,
): Promise<TaxDividend | null> {
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 120) : "";
  const paidAt = input.paidAt;
  const grossIls = nonNegative(input.grossIls);
  const taxWithheldIls = input.taxWithheldIls == null ? 0 : nonNegative(input.taxWithheldIls);
  if (!name || !isDate(paidAt) || grossIls == null || taxWithheldIls == null) return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null;
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO tax_dividends
         (workspace_id, name, paid_at, gross_ils, tax_withheld_ils, notes)
       VALUES ($1, $2, $3::date, $4, $5, $6) RETURNING id::text AS id`,
      [workspaceId, name, paidAt, grossIls, Math.min(taxWithheldIls, grossIls), notes],
    );
    if (!inserted) return null;
    const dividend = (await listTaxDividendsIn(tx, workspaceId)).find(
      (row) => row.id === toNumber(inserted.id),
    );
    if (!dividend) return null;
    await audit(
      tx,
      workspaceId,
      "tax.dividend.create",
      "tax_dividends",
      dividend.id,
      null,
      dividend,
    );
    return dividend;
  });
}

export async function taxSummary(client: SqlClient, workspaceId: string): Promise<TaxSummary> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const sales = await listTaxSalesIn(tx, workspaceId);
    const lots = await listTaxLotsIn(tx, workspaceId);
    const dividends = await listTaxDividendsIn(tx, workspaceId);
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
  });
}
