import type { Integration } from "../types";
import { fetchJSON, jsonBody } from "./core";

export function listIntegrations() {
  return fetchJSON<Integration[]>("/api/integrations");
}

export interface DeleteTransactionsResult {
  success: boolean;
  deleted: { txCount: number; syncCount: number; memoryCount: number };
}

export function deleteAllTransactions() {
  return fetchJSON<DeleteTransactionsResult>("/api/data/transactions", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: "delete-all-transactions" }), // server refuses without it
  });
}

export function deleteIntegration(credentialId: number) {
  return fetchJSON<{ success: boolean }>(`/api/integrations/${credentialId}`, {
    method: "DELETE",
  });
}

export function getIntegrationCredentials(credentialId: number) {
  return fetchJSON<{
    credentials: Record<string, string> | null;
    label: string | null;
    provider: string | null;
    requiresManualTwoFactor: boolean;
    hasTwoFactorToken: boolean;
    rememberHapoalimDevice?: boolean;
    scheduleHapoalim?: boolean;
  }>(`/api/integrations/${credentialId}`);
}

export type AutoBackupConfig = import("@/server/lib/auto-backup").AutoBackupConfig;

export function getAutoBackup() {
  return fetchJSON<AutoBackupConfig>("/api/backup/auto");
}

export function updateAutoBackup(patch: {
  enabled?: boolean;
  frequency?: "daily" | "weekly";
  dir?: string;
  passphrase?: string;
  /** The lock passphrase, asked again with the lock on when passphrase or dir changes. */
  secret?: string;
}) {
  return fetchJSON<AutoBackupConfig>("/api/backup/auto", jsonBody("PATCH", patch));
}

export function autoBackupAction(action: "run" | "open") {
  return fetchJSON<AutoBackupConfig>("/api/backup/auto", jsonBody("POST", { action }));
}

export interface McpDraft {
  id: number;
  tool: string;
  args: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

export function getMcpDrafts() {
  return fetchJSON<{ enabled: boolean; drafts: McpDraft[] }>("/api/mcp/drafts?status=pending");
}

export function decideMcpDraft(id: number, action: "approve" | "reject") {
  return fetchJSON<{ draft: McpDraft; applied: boolean }>(`/api/mcp/drafts/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
}
