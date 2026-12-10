import { apiFetch } from "@/lib/api";
import type {
  ImportDraftRow,
  ImportMapping,
  ImportSummary,
  PreviewRow,
  SignConvention,
} from "@/lib/import/types";

export interface AccountDto {
  id: number;
  provider: string;
  kind: "bank" | "card" | "other";
  number: string;
  label: string;
  currency: string;
}

export interface CategoryDto {
  id: number;
  name: string;
  kind: "expense" | "income";
  color: string | null;
}

export interface ParseDto {
  parseId: string;
  format: string;
  file: { name: string; sha256: string; size: number };
  sheetName: string;
  sheets: { name: string; hidden: boolean }[];
  header: { row: number; cells: string[] };
  mapping: ImportMapping;
  signConvention: SignConvention;
  dateOrder: "dmy" | "mdy" | "ymd";
  account: { id: number; label: string; kind: string; provider: string } | null;
  accountHint: { provider: string; kind: "bank" | "card"; label: string } | null;
  balance: { value: number; asOf: string; rowIndex: number } | null;
  rows: { total: number; offset: number; limit: number; page: ImportDraftRow[] };
  warnings: { code: string; detail?: string }[];
  pendingId?: number;
}

export interface PreviewDto {
  rows: PreviewRow[];
  summary: ImportSummary;
}

export interface BatchDto {
  id: number;
  fileName: string | null;
  accountLabel: string | null;
  status: string;
  added: number;
  duplicates: number;
  errors: number;
  createdAt: string;
  groupId: string | null;
  groupCount: number;
}

export interface PendingDto {
  id: number;
  fileName: string;
  reasonCode: string | null;
  size: number;
  status: string;
}

export const MAPPING_FIELDS: { key: keyof ImportMapping; label: string }[] = [
  { key: "date", label: "date" },
  { key: "processedDate", label: "processedDate" },
  { key: "description", label: "description" },
  { key: "amount", label: "amount" },
  { key: "debit", label: "debit" },
  { key: "credit", label: "credit" },
  { key: "kind", label: "kind" },
  { key: "memo", label: "memo" },
  { key: "balance", label: "balance" },
  { key: "identifier", label: "identifier" },
  { key: "originalAmount", label: "originalAmount" },
  { key: "originalCurrency", label: "originalCurrency" },
  { key: "installmentNumber", label: "installmentNumber" },
  { key: "installmentTotal", label: "installmentTotal" },
  { key: "accountRaw", label: "accountRaw" },
  { key: "categoryRaw", label: "categoryRaw" },
];

export async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(url, init);
  const body = (await response.json().catch(() => null)) as
    (T & { error?: string; code?: string }) | null;
  if (!response.ok) {
    const error = new Error(body?.error || `HTTP ${response.status}`) as Error & {
      code?: string;
      batchId?: number;
      status?: number;
    };
    error.code = body?.code;
    error.batchId = (body as { batchId?: number } | null)?.batchId;
    error.status = response.status;
    throw error;
  }
  return body as T;
}

export const post = <T>(url: string, body: unknown) =>
  requestJson<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export function emptyPreviewSummary(): ImportSummary {
  return {
    ready: 0,
    duplicates: 0,
    possibleDuplicates: 0,
    errors: 0,
    skipped: 0,
    needsReview: 0,
    autoCategorized: 0,
    expenses: 0,
    income: 0,
    transfers: 0,
    net: 0,
    byAccount: [],
  };
}

export function addPreviewSummary(target: ImportSummary, source: ImportSummary): void {
  target.ready += source.ready;
  target.duplicates += source.duplicates;
  target.possibleDuplicates += source.possibleDuplicates;
  target.errors += source.errors;
  target.skipped += source.skipped;
  target.needsReview += source.needsReview;
  target.autoCategorized += source.autoCategorized;
  target.expenses += source.expenses;
  target.income += source.income;
  target.transfers += source.transfers;
  target.net += source.net;
  const byAccount = new Map(target.byAccount.map((entry) => [entry.accountId, entry] as const));
  for (const entry of source.byAccount) {
    const existing = byAccount.get(entry.accountId);
    if (existing) {
      existing.count += entry.count;
      existing.net += entry.net;
    } else {
      target.byAccount.push({ ...entry });
    }
  }
}

export async function loadAll(result: ParseDto): Promise<ImportDraftRow[]> {
  const rows = [...result.rows.page];
  let offset = rows.length;
  while (offset < result.rows.total) {
    const page = await requestJson<{ rows: { page: ImportDraftRow[] } }>(
      `/api/import/parse/${result.parseId}?offset=${offset}&limit=1000`,
    );
    if (page.rows.page.length === 0) break;
    rows.push(...page.rows.page);
    offset += page.rows.page.length;
  }
  return rows;
}
