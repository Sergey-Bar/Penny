import "server-only";

import type Database from "better-sqlite3";
import type { ParsedMail } from "mailparser";
import {
  alertFromEmail,
  attachmentAllowed,
  emailErrorText,
  senderAllowed,
} from "@/lib/email-ingest";
import { israelToday } from "@/server/lib/date-utils";
import { logError } from "@/server/lib/log";
import { listAllWorkspaceIds } from "@/server/lib/workspace-context";
import { getDb } from "@/server/db";
import { createCapturedCharge } from "@/server/db/queries/manual-transactions";
import { createInbox } from "@/server/documents/repository";
import {
  getEmailIngestConfig,
  getEmailLastUid,
  recordEmailPoll,
  setEmailLastUid,
  type EmailIngestConfig,
} from "./config";

/** The slice of ImapFlow the poll needs; tests provide their own. */
export interface Mailbox {
  connect(): Promise<void>;
  logout(): Promise<void>;
  openFolder(folder: string): Promise<void>;
  search(criteria: Record<string, unknown>): Promise<number[]>;
  fetchSource(uid: number): Promise<Buffer | null>;
}

export interface PollResult {
  ok: boolean;
  processed: number;
  alerts: number;
  attachments: number;
  skipped: number;
  errors: number;
  lastUid: number;
}

const MAX_MESSAGES = 50;
const FIRST_RUN_DAYS = 7;

function firstWorkspace(db: Database.Database): number | null {
  const ids = listAllWorkspaceIds();
  if (ids.length > 0) return ids[0];
  const row = db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as
    { id: number } | undefined;
  return row?.id ?? null;
}

async function parseSource(source: Buffer): Promise<ParsedMail> {
  const { simpleParser } = await import("mailparser");
  return simpleParser(source);
}

/* v8 ignore start -- the real TLS client runs against a mailbox, not in the unit suite */
async function realMailbox(config: EmailIngestConfig): Promise<Mailbox> {
  const { ImapFlow } = await import("imapflow");
  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.password },
    logger: false,
    socketTimeout: 60_000,
  }) as unknown as {
    connect(): Promise<void>;
    logout(): Promise<void>;
    getMailboxLock(folder: string): Promise<{ release(): void }>;
    search(query: unknown, options: { uid: true }): Promise<number[] | false>;
    fetchOne(
      uid: number,
      query: { source: true },
      options: { uid: true },
    ): Promise<{ source?: Buffer } | false>;
  };
  let lock: { release(): void } | null = null;
  return {
    connect: () => client.connect(),
    logout: async () => {
      lock?.release();
      lock = null;
      await client.logout();
    },
    openFolder: async (folder) => {
      lock = await client.getMailboxLock(folder);
    },
    search: async (criteria) => {
      const result = await client.search(criteria, { uid: true });
      return Array.isArray(result) ? result : [];
    },
    fetchSource: async (uid) => {
      const message = await client.fetchOne(uid, { source: true }, { uid: true });
      return message && message.source ? message.source : null;
    },
  };
}
/* v8 ignore stop */

/**
 * Reads the allowed messages since the last UID once. A bank alert becomes a pending captured charge
 * (the same path as a text message); an allowed attachment goes to the documents inbox for the normal
 * extraction and review. Nothing is sent, moved or deleted in the mailbox.
 */
export async function pollEmail(
  options: {
    config?: EmailIngestConfig;
    mailbox?: Mailbox;
    db?: Database.Database;
    parse?: (source: Buffer) => Promise<ParsedMail>;
    now?: Date;
    maxMessages?: number;
  } = {},
): Promise<PollResult> {
  const config = options.config ?? getEmailIngestConfig();
  const empty: PollResult = {
    ok: true,
    processed: 0,
    alerts: 0,
    attachments: 0,
    skipped: 0,
    errors: 0,
    lastUid: getEmailLastUid(),
  };
  if (!config || !config.enabled) return empty;

  const db = options.db ?? getDb();
  const workspaceId = firstWorkspace(db);
  if (workspaceId === null) return { ...empty, ok: false };
  const parse = options.parse ?? parseSource;
  const now = options.now ?? new Date();
  const lastUid = getEmailLastUid();
  const criteria = lastUid
    ? { uid: `${lastUid + 1}:*` }
    : { since: new Date(now.getTime() - FIRST_RUN_DAYS * 86_400_000) };

  const mailbox = options.mailbox ?? (await realMailbox(config));
  const result: PollResult = { ...empty, lastUid };
  try {
    await mailbox.connect();
    await mailbox.openFolder(config.folder);
    const uids = (await mailbox.search(criteria)).sort((a, b) => a - b);
    const limit = Math.min(options.maxMessages ?? MAX_MESSAGES, MAX_MESSAGES);
    for (const uid of uids.slice(0, limit)) {
      try {
        const source = await mailbox.fetchSource(uid);
        if (!source) continue;
        const parsed = await parse(source);
        const from = parsed.from?.value?.[0]?.address ?? "";
        result.processed++;
        result.lastUid = Math.max(result.lastUid, uid);
        if (!senderAllowed(config.allowedSenders, from)) {
          result.skipped++;
          continue;
        }
        const alert = alertFromEmail(parsed.text ?? "", israelToday(now));
        if (alert) {
          createCapturedCharge(db, workspaceId, alert);
          result.alerts++;
        }
        const attachments = (parsed.attachments ?? []).filter((file) =>
          attachmentAllowed(file.filename ?? "", file.size ?? file.content.length),
        );
        for (const file of attachments.slice(0, 5)) {
          createInbox(workspaceId, {
            originalName: file.filename ?? "email-attachment",
            mime: file.contentType ?? "application/octet-stream",
            buffer: file.content,
            kind: "statement",
          });
          result.attachments++;
        }
      } catch (error) {
        result.errors++;
        logError("email/ingest", error, { uid });
      }
    }
    setEmailLastUid(result.lastUid);
    recordEmailPoll({
      lastPollAt: now.toISOString(),
      lastError:
        result.errors > 0 ? "Some messages could not be read; see the diagnostics log." : null,
    });
    return result;
  } catch (error) {
    const text = emailErrorText(error);
    recordEmailPoll({ lastPollAt: now.toISOString(), lastError: text });
    logError("email/ingest", error);
    return { ...result, ok: false, errors: result.errors + 1 };
  } finally {
    try {
      await mailbox.logout();
    } catch {
      // The connection may already be gone; the poll result is what matters.
    }
  }
}
