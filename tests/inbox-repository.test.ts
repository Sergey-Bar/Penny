import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let repo: typeof import("@/server/documents/repository");
let testDb: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-inbox-"));
  testDb = await createTestDatabase("penny_inbox_repository");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  repo = await import("@/server/documents/repository");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("document inbox repository", () => {
  it("stores a document, detects a duplicate and removes it", async () => {
    const input = {
      originalName: "statement.csv",
      mime: "text/csv",
      buffer: Buffer.from("date,description,amount\n2026-11-01,Shop,10\n"),
      kind: "statement" as const,
    };
    const first = await repo.createInbox(1, input);
    expect(first.duplicate).toBe(false);
    expect(first.document.status).toBe("pending");
    expect(first.document.kind).toBe("statement");
    expect(await repo.readInboxFile(1, first.document)).toEqual(input.buffer);

    const second = await repo.createInbox(1, input);
    expect(second.duplicate).toBe(true);
    expect(second.document.id).toBe(first.document.id);

    expect((await repo.listInbox(1)).some((doc) => doc.id === first.document.id)).toBe(true);
    expect(await repo.deleteInbox(1, first.document.id)).toBe(true);
    expect((await repo.listInbox(1)).some((doc) => doc.id === first.document.id)).toBe(false);
  });

  it("counts, finds by hash, changes kind and fails safely", async () => {
    const buffer = Buffer.from("date,description,amount\n2026-11-03,Shop,5\n");
    const created = await repo.createInbox(1, {
      originalName: "b.csv",
      mime: "text/csv",
      buffer,
      kind: "statement",
    });
    const sha = createHash("sha256").update(buffer).digest("hex");
    expect((await repo.findInboxBySha(1, sha))?.id).toBe(created.document.id);
    expect(await repo.countPendingInbox(1)).toBeGreaterThan(0);
    expect(await repo.setInboxKind(1, created.document.id, "receipt")).toBe(true);
    expect((await repo.getInboxDetail(1, created.document.id))?.kind).toBe("receipt");
    expect(await repo.markInboxFailed(1, created.document.id, "boom")).toBe(true);
    expect((await repo.getInboxDetail(1, created.document.id))?.status).toBe("failed");
    expect(() => repo.inboxFilePath(1, "../escape")).toThrow();
  });
});
