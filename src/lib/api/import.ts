import { ApiError, apiFetch, fetchJSON, friendlyError } from "./core";

export interface WiseStatementImportResult {
  format: "balance" | "history";
  rows: number;
  skipped: number;
  added: number;
  updated: number;
  duplicates: number;
}

/** Uploads a Wise statement file into a Wise connection. A failure's ApiError message is the server `code` when it has one. */
export async function importWiseStatement(
  credentialId: number,
  file: File,
): Promise<WiseStatementImportResult> {
  const body = new FormData();
  body.set("file", file);
  const res = await apiFetch(`/api/integrations/${credentialId}/wise-statement`, {
    method: "POST",
    body,
  });
  const text = await res.text().catch(() => "");
  if (!res.ok) {
    let code = "";
    try {
      code = String((JSON.parse(text) as { code?: unknown }).code ?? "");
    } catch {
      // Not JSON: fall back to the status text below.
    }
    throw new ApiError(code || friendlyError(res.status, text), res.status);
  }
  return JSON.parse(text) as WiseStatementImportResult;
}

export function getInboxAccounts() {
  return fetchJSON<{
    accounts: (import("../types").Account & { balance?: unknown })[];
  }>(`/api/import/accounts`);
}

export function updateAccountCardCycle(
  id: number,
  body: { cardChargeDay: number | null; cardPostingDays: number },
) {
  return fetchJSON<import("../types").Account>(`/api/accounts/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function getInbox(status?: import("../documents").DocumentStatus) {
  const query = status ? `?status=${status}` : "";
  return fetchJSON<{
    documents: import("../documents").InboxDocument[];
    pending: number;
  }>(`/api/inbox${query}`);
}

export function getInboxDocument(id: number) {
  return fetchJSON<import("../documents").InboxDetail>(`/api/inbox/${id}`);
}

export function uploadInbox(
  file: File,
  kind?: import("../documents").DocumentKind,
  consent = false,
) {
  const form = new FormData();
  form.append("file", file);
  if (kind) form.append("kind", kind);
  if (consent) form.append("consent", "true");
  return fetchJSON<{
    document: import("../documents").InboxDocument;
    detail?: import("../documents").InboxDetail;
    duplicate: boolean;
  }>(`/api/import/inbox`, { method: "POST", body: form });
}

export function updateInbox(
  id: number,
  body: {
    action: "extract" | "approve" | "reject" | "undo" | "kind";
    consent?: boolean;
    kind?: import("../documents").DocumentKind;
    edits?: Record<string, unknown>;
  },
) {
  return fetchJSON<import("../documents").InboxDetail>(`/api/inbox/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteInboxDocument(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/inbox/${id}`, { method: "DELETE" });
}

/** Rows read from a PDF or a statement image by the user's AI provider. Nothing is saved. */
export function extractDocumentRows(file: File) {
  const form = new FormData();
  form.append("file", file);
  return fetchJSON<{ rows: import("../text-import").ExtractedRow[] }>(`/api/import/document`, {
    method: "POST",
    body: form,
  });
}

/** Rows read from pasted text by the user's AI provider, for the sheet import preview. Nothing is saved. */
export function extractTextRows(text: string) {
  return fetchJSON<{ rows: import("../text-import").ExtractedRow[] }>(`/api/import/text`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}

export type ImportSource = "bank" | "card";

export async function importStatement(
  account: string,
  rows: { date: string; description: string; amount: number }[],
  dryRun = false,
  source: ImportSource = "bank",
  fileName?: string,
  currency?: string,
) {
  const payload = { account, rows, dryRun, source, fileName, currency };
  type Result = {
    ready: number;
    duplicates: number;
    added: number;
    batchId: number | null;
    categorized: number;
    needsReview: number;
  };
  try {
    return await fetchJSON<Result>(`/api/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    const response =
      error instanceof ApiError
        ? (error.details as { details?: { batchId?: unknown } } | undefined)
        : undefined;
    const batchId = response?.details?.batchId;
    if (
      error instanceof ApiError &&
      error.status === 503 &&
      error.code === "postCommitIncomplete" &&
      typeof batchId === "number"
    ) {
      // The rows committed; retry with the returned batch so it finishes the original batch
      // instead of creating a batch made only of duplicates.
      return fetchJSON<Result>(`/api/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, batchId }),
      });
    }
    throw error;
  }
}

export function listStatementImports() {
  return fetchJSON<{
    imports: {
      id: number;
      /** `sync-<id>`: the history row identifies its sync run, not a batch id. */
      ref: string;
      createdAt: string;
      fileName: string | null;
      account: string;
      rows: number;
    }[];
  }>(`/api/import`);
}

export function undoStatementImport(batch: string | number) {
  return fetchJSON<{ removed: number }>(`/api/import?batch=${encodeURIComponent(String(batch))}`, {
    method: "DELETE",
  });
}

export interface SheetRowInput {
  date: string;
  description: string;
  amount: number;
  kind: "expense" | "income";
  account: string;
  category?: string;
  tags?: string[];
  owner?: string | null;
  businessSharePct?: number;
  memo?: string | null;
}

export interface SheetImportResult {
  dryRun: boolean;
  ready: number;
  added: number;
  duplicates: number;
  errors: number;
  categorized: number;
  needsReview: number;
  importId: number | null;
  batchId: number | null;
  rows: { index: number; status: "added" | "duplicate" | "error"; code?: string }[];
}

/** Saves the smart sheet; dryRun only reports duplicates and per-row errors. */
export function importSheet(rows: SheetRowInput[], dryRun = false) {
  return fetchJSON<SheetImportResult>(`/api/import/sheet`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rows, dryRun }),
  });
}

export function undoSheetImport(importId: number) {
  return fetchJSON<{ removed: number }>(`/api/import/sheet?import=${importId}`, {
    method: "DELETE",
  });
}

/**
 * Category suggestions from merchant memory (never written by the server).
 */
export function suggestSheetCategories(
  rows: { description: string; kind: "expense" | "income" }[],
) {
  return fetchJSON<{
    suggestions: { index: number; categoryId: number; name: string; kind: "expense" | "income" }[];
  }>(`/api/import/sheet/suggest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rows }),
  });
}

export function getLegacyNotes() {
  return fetchJSON<import("../legacy").LegacyNotes>(`/api/legacy`);
}

export function saveLegacyNotes(notes: import("../legacy").LegacyNotes) {
  return fetchJSON<import("../legacy").LegacyNotes>(`/api/legacy`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(notes),
  });
}

export type FolderImportConfig = import("@/server/lib/folder-import").FolderImportConfig;

export function getFolderImport() {
  return fetchJSON<FolderImportConfig>(`/api/import/folder`);
}

export function updateFolderImport(
  patch:
    | { enabled?: boolean; dir?: string; account?: string; minutes?: number }
    | { action: "scan" | "open" },
) {
  return fetchJSON<FolderImportConfig>(`/api/import/folder`, {
    method: "action" in patch ? "POST" : "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export type LegacyExportConfig = import("@/server/lib/legacy-export").LegacyExportConfig;

export function getLegacyExport() {
  return fetchJSON<LegacyExportConfig>(`/api/legacy/export`);
}

export function updateLegacyExport(patch: {
  enabled?: boolean;
  frequency?: "weekly" | "monthly";
  dir?: string;
}) {
  return fetchJSON<LegacyExportConfig>(`/api/legacy/export`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

/** body: { html } to store + export the document, or { action: "open" } to open the folder. */
export function postLegacyExport(body: { html: string } | { action: "open" }) {
  return fetchJSON<LegacyExportConfig>(`/api/legacy/export`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
