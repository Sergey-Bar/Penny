import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { closeDb, getDb } from "@/server/db";
import { backupDir, snapshotTo } from "@/server/db/backup";
import { dbPath } from "@/server/lib/data-dir";
import { writeOwnerOnly } from "@/server/lib/owner-only-file";
import { databaseKey, probeDatabaseWithKey, rotationJournalPath } from "@/server/db/encryption";
import { rotateDatabaseKey } from "@/server/db/rotate-key";

function workspaceCount(): number {
  return (getDb().prepare("SELECT COUNT(*) AS n FROM workspaces").get() as { n: number }).n;
}

describe("database key rotation", () => {
  it("rotates the live key, reopens the database and rejects the old key", () => {
    const before = workspaceCount();
    const oldKey = databaseKey();
    const result = rotateDatabaseKey();
    expect(result.rotatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const newKey = databaseKey();
    expect(newKey).not.toBe(oldKey);
    expect(workspaceCount()).toBe(before);
    expect(fs.existsSync(rotationJournalPath())).toBe(false);

    closeDb();
    expect(workspaceCount()).toBe(before);
    expect(() => probeDatabaseWithKey(dbPath(), oldKey)).toThrow();
    expect(() => {
      const db = probeDatabaseWithKey(dbPath(), newKey);
      db.close();
    }).not.toThrow();
  });

  it("re-wraps the local backups under the new key", () => {
    const db = getDb();
    fs.mkdirSync(backupDir(), { recursive: true });
    const backup = path.join(backupDir(), "penny-test-rotate.db");
    snapshotTo(db, backup);
    const oldKey = databaseKey();
    const result = rotateDatabaseKey();
    expect(result.rekeyedBackups).toBeGreaterThanOrEqual(1);
    const newKey = databaseKey();
    const opened = probeDatabaseWithKey(backup, newKey);
    opened.close();
    expect(() => probeDatabaseWithKey(backup, oldKey)).toThrow();
  });

  it("completes a rotation that crashed after the live rekey", () => {
    const oldKey = databaseKey();
    const newKey = crypto.randomBytes(32).toString("hex");
    writeOwnerOnly(rotationJournalPath(), JSON.stringify({ oldKey, newKey }));
    const db = getDb();
    db.pragma(`rekey = "x'${newKey}'"`);
    closeDb();

    // Startup reads the journal, keeps the new key and finishes the rotation.
    expect(databaseKey()).toBe(newKey);
    expect(fs.existsSync(rotationJournalPath())).toBe(false);
    expect(workspaceCount()).toBeGreaterThan(0);
  });
});
