import "server-only";

import { decrypt, encrypt } from "@/server/lib/encryption";
import {
  deleteGlobalSetting,
  getGlobalSetting,
  setGlobalSetting,
} from "@/server/db/queries/settings";
import { parseSenderAllowlist } from "@/lib/email-ingest";

export interface EmailIngestConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  folder: string;
  allowedSenders: string[];
  enabled: boolean;
}

export interface EmailIngestInput {
  host?: unknown;
  port?: unknown;
  secure?: unknown;
  user?: unknown;
  password?: unknown;
  folder?: unknown;
  allowedSenders?: unknown;
  enabled?: unknown;
}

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

const CONFIG_KEY = "email_ingest_config";
const STATUS_KEY = "email_ingest_status";
const LAST_UID_KEY = "email_ingest_last_uid";
const HOST = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/i;

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return trimmed.length <= max && !/[\r\n]/.test(trimmed) ? trimmed : "";
}

export function normalizeEmailConfig(
  input: EmailIngestInput,
  previous: EmailIngestConfig | null,
): EmailIngestConfig {
  const host = (text(input.host, 253) || previous?.host || "").toLowerCase();
  if (!HOST.test(host)) throw new Error("host must be a hostname without a scheme");
  const port =
    input.port === undefined
      ? (previous?.port ?? 993)
      : typeof input.port === "number"
        ? input.port
        : typeof input.port === "string" && input.port.trim() !== ""
          ? Number(input.port)
          : Number.NaN;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("port must be 1-65535");
  const secure = input.secure === undefined ? (previous?.secure ?? true) : input.secure === true;
  const user = text(input.user, 320) || previous?.user || "";
  if (!user) throw new Error("user is required");
  const password = text(input.password, 500) || previous?.password || "";
  if (!password) throw new Error("app password is required");
  const folder = text(input.folder, 100) || previous?.folder || "INBOX";
  const allowlistInput =
    input.allowedSenders === undefined
      ? (previous?.allowedSenders.join("\n") ?? "")
      : Array.isArray(input.allowedSenders)
        ? input.allowedSenders.join("\n")
        : String(input.allowedSenders ?? "");
  const allowedSenders = parseSenderAllowlist(allowlistInput);
  if (allowedSenders.length === 0)
    throw new Error("at least one sender address or @domain is required");
  return {
    host,
    port,
    secure,
    user,
    password,
    folder,
    allowedSenders,
    enabled: input.enabled === undefined ? (previous?.enabled ?? true) : input.enabled === true,
  };
}

export function envelope(value: string): string {
  const encrypted = encrypt(value);
  return JSON.stringify({
    e: encrypted.encrypted.toString("base64"),
    i: encrypted.iv.toString("base64"),
    t: encrypted.authTag.toString("base64"),
  });
}

export function openEnvelope(raw: string): string {
  const parsed = JSON.parse(raw) as { e?: string; i?: string; t?: string };
  if (!parsed.e || !parsed.i || !parsed.t) throw new Error("invalid envelope");
  return decrypt({
    encrypted: Buffer.from(parsed.e, "base64"),
    iv: Buffer.from(parsed.i, "base64"),
    authTag: Buffer.from(parsed.t, "base64"),
  });
}

export function getEmailIngestConfig(): EmailIngestConfig | null {
  const raw = getGlobalSetting(CONFIG_KEY);
  if (!raw) return null;
  const parsed = JSON.parse(openEnvelope(raw)) as Partial<EmailIngestConfig>;
  if (
    typeof parsed.host !== "string" ||
    typeof parsed.port !== "number" ||
    typeof parsed.user !== "string" ||
    typeof parsed.password !== "string" ||
    !Array.isArray(parsed.allowedSenders)
  )
    throw new Error("The saved email configuration is incomplete. Save it again.");
  return parsed as EmailIngestConfig;
}

function readStatus(): { lastPollAt: string | null; lastError: string | null } {
  const raw = getGlobalSetting(STATUS_KEY);
  if (!raw) return { lastPollAt: null, lastError: null };
  try {
    const parsed = JSON.parse(raw) as { lastPollAt?: unknown; lastError?: unknown };
    return {
      lastPollAt: typeof parsed.lastPollAt === "string" ? parsed.lastPollAt : null,
      lastError: typeof parsed.lastError === "string" ? parsed.lastError : null,
    };
  } catch {
    return { lastPollAt: null, lastError: null };
  }
}

export function getEmailIngestStatus(): EmailIngestStatus {
  let config: EmailIngestConfig | null = null;
  let error: string | null = null;
  try {
    config = getEmailIngestConfig();
  } catch {
    error = "The saved email configuration is unreadable. Save it again.";
  }
  const status = readStatus();
  return {
    configured: config !== null,
    host: config?.host ?? null,
    port: config?.port ?? null,
    secure: config?.secure ?? true,
    user: config?.user ?? null,
    folder: config?.folder ?? "INBOX",
    allowedSenders: config?.allowedSenders ?? [],
    enabled: config?.enabled ?? false,
    lastPollAt: status.lastPollAt,
    lastError: error ?? status.lastError,
  };
}

export function saveEmailIngestConfig(input: EmailIngestInput): EmailIngestStatus {
  const config = normalizeEmailConfig(input, getEmailIngestConfig());
  setGlobalSetting(CONFIG_KEY, envelope(JSON.stringify(config)));
  setGlobalSetting(STATUS_KEY, JSON.stringify({ lastPollAt: null, lastError: null }));
  return getEmailIngestStatus();
}

export function clearEmailIngestConfig(): void {
  deleteGlobalSetting(CONFIG_KEY);
  deleteGlobalSetting(STATUS_KEY);
  deleteGlobalSetting(LAST_UID_KEY);
}

export function getEmailLastUid(): number {
  const value = Number(getGlobalSetting(LAST_UID_KEY));
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export function setEmailLastUid(uid: number): void {
  if (Number.isSafeInteger(uid) && uid > 0) setGlobalSetting(LAST_UID_KEY, String(uid));
}

export function recordEmailPoll(update: { lastPollAt?: string; lastError?: string | null }): void {
  const current = readStatus();
  setGlobalSetting(
    STATUS_KEY,
    JSON.stringify({
      lastPollAt: update.lastPollAt ?? current.lastPollAt,
      lastError:
        update.lastError === undefined
          ? current.lastError
          : (update.lastError?.slice(0, 500) ?? null),
    }),
  );
}
