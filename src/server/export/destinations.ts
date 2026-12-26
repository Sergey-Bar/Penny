/**
 * Application-level export destinations: CSV/JSON, YNAB, Google Sheets and an optional MoneyMatter
 * write with explicit draft approval. No database engine is involved and no export runs on its own.
 */

export interface ExportTransaction {
  date: string;
  amount: number;
  description: string;
  memo?: string | null;
  account?: string | null;
  currency?: string | null;
  source?: string | null;
  identifier?: string | null;
}

export type ExportFormat = "csv" | "json" | "ynab" | "google_sheets" | "money_matter";

function csvCell(value: string | number | null | undefined): string {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(transactions: ExportTransaction[]): string {
  const header = [
    "date",
    "amount",
    "description",
    "memo",
    "account",
    "currency",
    "source",
    "identifier",
  ];
  const rows = transactions.map((tx) => [
    tx.date,
    tx.amount,
    tx.description,
    tx.memo ?? "",
    tx.account ?? "",
    tx.currency ?? "ILS",
    tx.source ?? "",
    tx.identifier ?? "",
  ]);
  return [header.join(","), ...rows.map((row) => row.map(csvCell).join(","))].join("\n") + "\n";
}

export function toJson(transactions: ExportTransaction[]): string {
  return (
    JSON.stringify({ format: "penny-transactions-export", version: 1, transactions }, null, 2) +
    "\n"
  );
}

/** YNAB import format: tab-separated Date, Payee, Memo, Outflow, Inflow. */
export function toYnabTsv(transactions: ExportTransaction[]): string {
  const header = ["Date", "Payee", "Memo", "Outflow", "Inflow"].join("\t");
  const rows = transactions.map((tx) => {
    const amount = Number.isFinite(tx.amount) ? tx.amount : 0;
    const outflow = amount < 0 ? Math.abs(amount).toFixed(2) : "0.00";
    const inflow = amount > 0 ? amount.toFixed(2) : "0.00";
    const payee = (tx.description || "Imported transaction").replace(/\t/g, " ").trim();
    const memo = (tx.memo ?? "").replace(/\t/g, " ").trim();
    return [tx.date, payee, memo, outflow, inflow].join("\t");
  });
  return [header, ...rows].join("\n") + "\n";
}

/** Google Sheets rows: a header row followed by the same columns as CSV. */
export function toGoogleSheetsRows(transactions: ExportTransaction[]): (string | number)[][] {
  const header = ["Date", "Description", "Amount", "Currency", "Account", "Source", "Identifier"];
  return [
    header,
    ...transactions.map((tx) => [
      tx.date,
      tx.description,
      tx.amount,
      tx.currency ?? "ILS",
      tx.account ?? "",
      tx.source ?? "",
      tx.identifier ?? "",
    ]),
  ];
}

export interface ExportPreview {
  format: ExportFormat;
  rows: number;
  requiresApproval: boolean;
  previewHash: string;
  items: Record<string, unknown>[];
}

function stableHash(value: unknown): string {
  // Small deterministic FNV-1a hash is enough to bind an approval to an exact preview payload.
  const text = JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function moneyMatterItems(transactions: ExportTransaction[]): Record<string, unknown>[] {
  return transactions.map((tx) => ({
    date: tx.date,
    amount: tx.amount,
    description: tx.description,
    memo: tx.memo ?? null,
    account: tx.account ?? null,
    currency: tx.currency ?? "ILS",
    external_id: tx.identifier ?? null,
  }));
}

/** MoneyMatter write export is a draft preview only; nothing is sent until a person approves it. */
export function moneyMatterExportPreview(transactions: ExportTransaction[]): ExportPreview {
  const items = moneyMatterItems(transactions);
  return {
    format: "money_matter",
    rows: items.length,
    requiresApproval: true,
    previewHash: stableHash(items),
    items,
  };
}

export interface MoneyMatterApproval {
  approved: boolean;
  previewHash: string;
  approvals: number;
}

export async function commitMoneyMatterExport(
  input: {
    baseUrl?: string;
    accessToken: string;
    transactions: ExportTransaction[];
    approval: MoneyMatterApproval;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<{ sent: number; skipped: number }> {
  const preview = moneyMatterExportPreview(input.transactions);
  if (input.approval.approved !== true)
    throw new Error("MoneyMatter export requires explicit approval");
  if (input.approval.previewHash !== preview.previewHash) {
    throw new Error("MoneyMatter export approval does not match the draft preview");
  }
  const baseUrl = (input.baseUrl ?? "https://api.moneymatter.app/api/v1").replace(/\/+$/, "");
  let sent = 0;
  for (const item of preview.items) {
    const response = await fetchImpl(`${baseUrl}/transactions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${input.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(item),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`MoneyMatter export failed with HTTP ${response.status}`);
    sent += 1;
  }
  return { sent, skipped: preview.rows - sent };
}

/** Appends rows to a user-owned Google Sheet through the Sheets API with the user's OAuth token. */
export async function appendGoogleSheetsRows(
  input: {
    spreadsheetId: string;
    range: string;
    accessToken: string;
    transactions: ExportTransaction[];
  },
  fetchImpl: typeof fetch = fetch,
): Promise<{ rows: number }> {
  const rows = toGoogleSheetsRows(input.transactions);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(input.spreadsheetId)}/values/${encodeURIComponent(input.range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { authorization: `Bearer ${input.accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ values: rows }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Google Sheets append failed with HTTP ${response.status}`);
  return { rows: rows.length - 1 };
}

/** Creates YNAB transactions from the user's own budget and account ids. */
export async function sendYnabTransactions(
  input: {
    accessToken: string;
    budgetId: string;
    accountId: string;
    transactions: ExportTransaction[];
  },
  fetchImpl: typeof fetch = fetch,
): Promise<{ created: number }> {
  const body = {
    transactions: input.transactions.map((tx) => ({
      account_id: input.accountId,
      date: tx.date,
      amount: Math.round((Number.isFinite(tx.amount) ? tx.amount : 0) * 1000),
      payee_name: tx.description || "Imported transaction",
      memo: tx.memo ?? undefined,
      import_id: tx.identifier ?? undefined,
    })),
  };
  const response = await fetchImpl(
    `https://api.ynab.com/v1/budgets/${encodeURIComponent(input.budgetId)}/transactions`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${input.accessToken}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!response.ok) throw new Error(`YNAB export failed with HTTP ${response.status}`);
  const payload = (await response.json().catch(() => null)) as {
    data?: { transaction_ids?: unknown[] };
  } | null;
  return {
    created: Array.isArray(payload?.data?.transaction_ids)
      ? payload.data.transaction_ids.length
      : input.transactions.length,
  };
}

export function formatExport(
  format: Exclude<ExportFormat, "money_matter">,
  transactions: ExportTransaction[],
): string {
  switch (format) {
    case "csv":
      return toCsv(transactions);
    case "json":
      return toJson(transactions);
    case "ynab":
      return toYnabTsv(transactions);
    case "google_sheets":
      return JSON.stringify(toGoogleSheetsRows(transactions));
  }
}
