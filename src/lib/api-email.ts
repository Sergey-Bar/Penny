import { fetchJSON } from "./api";

export interface EmailIngestStatus {
  configured: boolean;
  host: string | null;
  port: number | null;
  secure: boolean;
  user: string | null;
  folder: string;
  allowedSenders: string[];
  enabled: boolean;
  lastPollAt: string | null;
  lastError: string | null;
}

export interface EmailIngestInput {
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  password?: string;
  folder?: string;
  allowedSenders?: string;
  enabled?: boolean;
}

export function getEmailIngest() {
  return fetchJSON<EmailIngestStatus>("/api/integrations/email");
}

export function saveEmailIngest(input: EmailIngestInput) {
  return fetchJSON<EmailIngestStatus>("/api/integrations/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function clearEmailIngest() {
  return fetchJSON<EmailIngestStatus>("/api/integrations/email", { method: "DELETE" });
}

export function pollEmailIngest() {
  return fetchJSON<{
    ok: boolean;
    processed: number;
    alerts: number;
    attachments: number;
    skipped: number;
    errors: number;
  }>("/api/integrations/email/poll", { method: "POST" });
}
