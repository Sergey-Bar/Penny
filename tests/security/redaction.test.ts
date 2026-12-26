import fc from "fast-check";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fuzzOptions } from "../fuzz/support";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "../v3/helpers/postgres";

// L6 security: secrets must not survive a log line, an audit row or a cloud prompt. The pattern
// rules are the last line of defence, so they get a property test as well as examples.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-redact-"));

const { redact, redactKnownSecrets, redactError } = await import("@/server/lib/redact");
const { writeAudit } = await import("@/server/audit/audit");
const { closeV3Databases } = await import("@/server/v3/db");

const SECRET = fc.string({ minLength: 12, maxLength: 40 }).filter((s) => /^[A-Za-z0-9]+$/.test(s));

describe("redact", () => {
  it("removes key=value, JSON, bearer, API keys, emails, cards, IBANs, phones and long ids", () => {
    const text = [
      "password=hunter2hunter2",
      '{"token":"abc123abc123"}',
      "Authorization: Bearer abcdefghijklmnop",
      "key sk-abcdefghijklmnopqrstuv",
      "mail me at someone@example.co.il",
      "card 4111 1111 1111 1111",
      "iban IL620108000000099999999",
      "phone 054-123-4567",
      "id 123456789",
    ].join("\n");

    const out = redact(text);
    for (const secret of [
      "hunter2hunter2",
      "abc123abc123",
      "abcdefghijklmnop",
      "sk-abcdefghijklmnopqrstuv",
      "someone@example.co.il",
      "4111 1111 1111 1111",
      "IL620108000000099999999",
      "054-123-4567",
      "123456789",
    ]) {
      expect(out, secret).not.toContain(secret);
    }
  });

  it("never leaves a fuzzed password value after password=", () => {
    fc.assert(
      fc.property(SECRET, (secret) => {
        expect(redact(`login failed password=${secret}`)).not.toContain(secret);
        expect(redact(`{"password":"${secret}"}`)).not.toContain(secret);
      }),
      fuzzOptions,
    );
  });

  it("replaces a stored secret verbatim, even when it matches no pattern", () => {
    expect(redactKnownSecrets("login failed for 1234/Passw0rd!", ["Passw0rd!"])).toBe(
      "login failed for 1234/[redacted]",
    );
    // A three-character credential is still a credential; standalone tokens are replaced.
    expect(redactKnownSecrets("abc abc", ["abc"])).toBe("[redacted] [redacted]");
  });

  it("drops stack traces from an error", () => {
    const error = new Error("password=hunter2hunter2");
    error.stack = "stack with password=hunter2hunter2";
    expect(redactError(error)).toBe("Error: password=[redacted]");
  });
});

describe("audit rows", () => {
  let testDb: TestDatabase;
  const envBackup = {
    url: process.env.PENNY_DATABASE_URL,
    appUrl: process.env.PENNY_DATABASE_APP_URL,
  };

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_redaction");
    await testDb.owner.query(
      "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Redaction', 'redaction')",
    );
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
  });

  afterAll(async () => {
    await closeV3Databases();
    for (const [name, value] of [
      ["PENNY_DATABASE_URL", envBackup.url],
      ["PENNY_DATABASE_APP_URL", envBackup.appUrl],
    ] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("records an actor, action and redacted payload", async () => {
    await writeAudit({
      workspaceId: 1,
      actor: "owner",
      action: "settings.update",
      entityType: "settings",
      entityId: 1,
      before: { password: "hunter2hunter2", accountNumber: "123456", theme: "dark" },
      after: { token: "abc123abc123", theme: "light" },
    });

    const row = await testDb.owner.get<{
      actor: string;
      action: string;
      entity_type: string;
      before_json: string;
      after_json: string;
    }>(
      `SELECT actor, action, entity_type, before_json::text AS before_json,
              after_json::text AS after_json
         FROM audit_log ORDER BY id DESC LIMIT 1`,
    );

    expect(row).toMatchObject({
      actor: "owner",
      action: "settings.update",
      entity_type: "settings",
    });
    expect(row!.before_json).not.toContain("hunter2hunter2");
    expect(row!.before_json).not.toContain("123456");
    expect(row!.after_json).not.toContain("abc123abc123");
    expect(row!.before_json).toContain("dark");
  });

  it("never throws for an unserialisable payload", async () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    await expect(
      writeAudit({
        actor: "owner",
        action: "audit.test",
        entityType: "test",
        before: circular,
      }),
    ).resolves.toBeUndefined();
  });
});
