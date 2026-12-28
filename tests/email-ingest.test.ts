import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

import {
  alertFromEmail,
  attachmentAllowed,
  EMAIL_ATTACHMENT_POLICY,
  parseSenderAllowlist,
  senderAllowed,
} from "@/lib/email-ingest";

const ALERT = 'בכרטיסך המסתיים ב-1234 אושרה עסקה ב-שופרסל בסך 99.90 ש"ח';

function rawEmail(from: string, withAttachment: boolean): Buffer {
  const pdf = Buffer.from("%PDF-1.4\n%test\n").toString("base64");
  return Buffer.from(
    [
      `From: ${from}`,
      "To: me@example.com",
      "Subject: card alert",
      "MIME-Version: 1.0",
      'Content-Type: multipart/mixed; boundary="b1"',
      "",
      "--b1",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      ALERT,
      ...(withAttachment
        ? [
            "--b1",
            'Content-Type: application/pdf; name="statement.pdf"',
            'Content-Disposition: attachment; filename="statement.pdf"',
            "Content-Transfer-Encoding: base64",
            "",
            pdf,
          ]
        : []),
      "--b1--",
      "",
    ].join("\r\n"),
  );
}

let testDb: TestDatabase;

async function resetPollTables(): Promise<void> {
  await testDb.owner.query("DELETE FROM document_inbox");
  await testDb.owner.query("DELETE FROM transactions");
  await testDb.owner.query("DELETE FROM sync_runs");
}

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-email-"));
  globalThis.__pennyDataKey = undefined;
  testDb = await createTestDatabase("penny_email_ingest");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home') ON CONFLICT (id) DO NOTHING",
  );
});

afterAll(async () => {
  delete process.env.PENNY_DATABASE_URL;
  await closeV3Databases();
  await testDb?.close();
  await stopSharedPostgres();
});

describe("email allowlist", () => {
  it("accepts exact addresses and domains, but never a display name", () => {
    const list = parseSenderAllowlist("Alerts@Bank.co.il, @card.co.il, not-an-email, mailto:x@y.z");
    expect(list).toEqual(["alerts@bank.co.il", "@card.co.il"]);
    expect(senderAllowed(list, "Bank <Alerts@bank.co.il>")).toBe(true);
    expect(senderAllowed(list, "robot@card.co.il")).toBe(true);
    expect(senderAllowed(list, "evil@bank.co.il.example")).toBe(false);
    expect(senderAllowed(list, "Bank Alerts")).toBe(false);
  });
});

describe("email attachments", () => {
  it("accepts only statements under the size cap", () => {
    expect(attachmentAllowed("statement.pdf", 1000)).toBe(true);
    expect(attachmentAllowed("rows.CSV", 1000)).toBe(true);
    expect(attachmentAllowed("statement.exe", 1000)).toBe(false);
    expect(attachmentAllowed("statement.pdf", EMAIL_ATTACHMENT_POLICY.maxBytes + 1)).toBe(false);
    expect(attachmentAllowed("statement.pdf", 0)).toBe(false);
  });

  it("parses a card alert from the message text", () => {
    expect(alertFromEmail(ALERT, "2026-12-01")).toMatchObject({ amount: 99.9, last4: "1234" });
    expect(alertFromEmail("hello", "2026-12-01")).toBeNull();
  });
});

describe("email configuration", () => {
  it("stores the password encrypted and never returns it", async () => {
    const { getEmailIngestConfig, saveEmailIngestConfig } = await import("@/server/email/config");
    const status = saveEmailIngestConfig({
      host: "imap.example.com",
      port: 993,
      secure: true,
      user: "me@example.com",
      password: "app-password",
      folder: "INBOX",
      allowedSenders: "alerts@bank.co.il",
      enabled: true,
    });
    expect(status.configured).toBe(true);
    expect(JSON.stringify(status)).not.toContain("app-password");
    expect(getEmailIngestConfig()?.password).toBe("app-password");
    expect(() => saveEmailIngestConfig({ host: "https://x", password: "next" })).toThrow(
      /hostname/,
    );
  });
});

describe("email poll", () => {
  it("skips a disallowed sender and ingests an alert plus a PDF from an allowed one", async () => {
    await resetPollTables();
    const { pollEmail } = await import("@/server/email/poll");
    const allowed = rawEmail("Bank Alerts <alerts@bank.co.il>", true);
    const denied = rawEmail("Spam <evil@example.com>", false);
    const mailbox = {
      connect: vi.fn(async () => {}),
      logout: vi.fn(async () => {}),
      openFolder: vi.fn(async () => {}),
      search: vi.fn(async () => [1, 2]),
      fetchSource: vi.fn(async (uid: number) => (uid === 1 ? allowed : denied)),
    };
    const result = await pollEmail({
      config: {
        host: "imap.example.com",
        port: 993,
        secure: true,
        user: "me@example.com",
        password: "app-password",
        folder: "INBOX",
        allowedSenders: ["@bank.co.il"],
        enabled: true,
      },
      mailbox,
      now: new Date("2026-12-01T10:00:00Z"),
    });

    expect(result).toMatchObject({ ok: true, processed: 2, alerts: 1, attachments: 1, skipped: 1 });
    const transactions = await testDb.owner.all<{ amount: string; status: string }>(
      "SELECT charged_amount::text AS amount, status FROM transactions WHERE dedup_hash LIKE 'sms:%'",
    );
    expect(transactions.map((row) => ({ amount: Number(row.amount), status: row.status }))).toEqual(
      [{ amount: -99.9, status: "pending" }],
    );
    const inbox = await testDb.owner.all<{ name: string; kind: string }>(
      "SELECT original_name AS name, kind FROM document_inbox",
    );
    expect(inbox).toEqual([{ name: "statement.pdf", kind: "statement" }]);
    expect(mailbox.logout).toHaveBeenCalled();
  });

  it("keeps going when one message cannot be parsed", async () => {
    await resetPollTables();
    const { pollEmail } = await import("@/server/email/poll");
    const good = rawEmail("Bank <alerts@bank.co.il>", false);
    const mailbox = {
      connect: vi.fn(async () => {}),
      logout: vi.fn(async () => {}),
      openFolder: vi.fn(async () => {}),
      search: vi.fn(async () => [3, 4]),
      fetchSource: vi.fn(async (uid: number) => (uid === 3 ? good : Buffer.from("not a message"))),
    };
    const result = await pollEmail({
      config: {
        host: "imap.example.com",
        port: 993,
        secure: true,
        user: "me@example.com",
        password: "app-password",
        folder: "INBOX",
        allowedSenders: ["@bank.co.il"],
        enabled: true,
      },
      mailbox,
      now: new Date("2026-12-02T10:00:00Z"),
      parse: async (source) => {
        if (source.toString() === "not a message") throw new Error("bad message");
        const { simpleParser } = await import("mailparser");
        return simpleParser(source);
      },
    });
    expect(result.ok).toBe(true);
    expect(result.errors).toBeGreaterThanOrEqual(1);
    expect(result.alerts).toBeGreaterThanOrEqual(1);
  });
});

describe("email configuration edge cases", () => {
  const previous = {
    host: "imap.example.com",
    port: 993,
    secure: true,
    user: "me@example.com",
    password: "saved-password",
    folder: "Alerts",
    allowedSenders: ["@bank.co.il"],
    enabled: true,
  };

  it("keeps the saved values and password when a field is omitted", async () => {
    const { normalizeEmailConfig } = await import("@/server/email/config");
    const next = normalizeEmailConfig({ user: "me@example.com" }, previous);
    expect(next).toMatchObject({
      host: "imap.example.com",
      port: 993,
      secure: true,
      folder: "Alerts",
      password: "saved-password",
      allowedSenders: ["@bank.co.il"],
    });
    expect(() => normalizeEmailConfig({ host: "imap.example.com", port: 0 }, previous)).toThrow(
      /port/,
    );
    expect(() => normalizeEmailConfig({ host: "imap.example.com", port: true }, previous)).toThrow(
      /port/,
    );
    expect(() => normalizeEmailConfig({ host: "imap.example.com", port: " " }, previous)).toThrow(
      /port/,
    );
    expect(() => normalizeEmailConfig({ host: "imap.example.com", password: "x" }, null)).toThrow(
      /user/,
    );
    expect(() => normalizeEmailConfig({ host: "imap.example.com", user: "a@b.com" }, null)).toThrow(
      /password/,
    );
    expect(() =>
      normalizeEmailConfig({ host: "imap.example.com", user: "a@b.com", password: "x" }, null),
    ).toThrow(/sender/);
  });

  it("reports an unreadable saved configuration without throwing", async () => {
    const { clearEmailIngestConfig, getEmailIngestStatus } = await import("@/server/email/config");
    const { setGlobalSetting } = await import("@/server/db/queries/settings");
    setGlobalSetting("email_ingest_config", "not a config");
    const status = getEmailIngestStatus();
    expect(status.configured).toBe(false);
    expect(status.lastError).toMatch(/unreadable/);
    clearEmailIngestConfig();
    expect(getEmailIngestStatus().configured).toBe(false);
  });

  it("stores a bounded last UID and merges the poll status", async () => {
    const { clearEmailIngestConfig, getEmailLastUid, recordEmailPoll, setEmailLastUid } =
      await import("@/server/email/config");
    setEmailLastUid(0);
    expect(getEmailLastUid()).toBe(0);
    setEmailLastUid(42);
    expect(getEmailLastUid()).toBe(42);
    recordEmailPoll({ lastPollAt: "2026-12-01T10:00:00.000Z", lastError: "x" });
    recordEmailPoll({ lastError: null });
    clearEmailIngestConfig();
    expect(getEmailLastUid()).toBe(0);
  });
});

describe("email poll edge cases", () => {
  const config = {
    host: "imap.example.com",
    port: 993,
    secure: true,
    user: "me@example.com",
    password: "app-password",
    folder: "INBOX",
    allowedSenders: ["@bank.co.il"],
    enabled: true,
  };
  const mailbox = (overrides: Record<string, unknown> = {}) => ({
    connect: vi.fn(async () => {}),
    logout: vi.fn(async () => {}),
    openFolder: vi.fn(async () => {}),
    search: vi.fn(async () => []),
    fetchSource: vi.fn(async () => null),
    ...overrides,
  });

  it("does nothing when the mailbox is disabled", async () => {
    const { pollEmail } = await import("@/server/email/poll");
    const box = mailbox();
    const result = await pollEmail({ config: { ...config, enabled: false }, mailbox: box });
    expect(result).toMatchObject({ ok: true, processed: 0 });
    expect(box.connect).not.toHaveBeenCalled();
  });

  it("skips an empty source, caps the batch and tolerates a failed logout", async () => {
    await resetPollTables();
    const { pollEmail } = await import("@/server/email/poll");
    const good = rawEmail("Bank <alerts@bank.co.il>", false);
    const box = mailbox({
      search: vi.fn(async () => [1, 2, 3]),
      fetchSource: vi.fn(async (uid: number) => (uid === 1 ? null : good)),
      logout: vi.fn(async () => {
        throw new Error("already gone");
      }),
    });
    const result = await pollEmail({
      config,
      mailbox: box,
      now: new Date("2026-12-03T10:00:00Z"),
      maxMessages: 2,
    });
    expect(result.ok).toBe(true);
    expect(result.processed).toBe(1);
    expect(result.alerts).toBe(1);
  });

  it("returns a failed poll when the connection fails", async () => {
    const { pollEmail } = await import("@/server/email/poll");
    const { getEmailIngestStatus } = await import("@/server/email/config");
    const box = mailbox({
      connect: vi.fn(async () => {
        throw new Error("connect refused");
      }),
    });
    const result = await pollEmail({ config, mailbox: box, now: new Date("2026-12-04T10:00:00Z") });
    expect(result.ok).toBe(false);
    expect(result.errors).toBe(1);
    expect(getEmailIngestStatus().lastError).toContain("connect refused");
  });
});
