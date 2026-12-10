import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let dir: string;
let dbFile: string;
let encryption: typeof import("@/server/db/encryption");

const plainHeader = Buffer.from("SQLite format 3\0", "latin1");

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-db-cipher-"));
  process.env.PENNY_DATA_DIR = dir;
  dbFile = path.join(dir, "penny.db");
  encryption = await import("@/server/db/encryption");
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const isPlain = (file: string) => fs.readFileSync(file).subarray(0, 16).equals(plainHeader);

describe("SQLCipher database at rest", () => {
  it("creates a key, encrypts a new database and reopens it with the same key", () => {
    const db = encryption.openDatabase(dbFile);
    db.exec("CREATE TABLE secret (value TEXT)");
    db.prepare("INSERT INTO secret VALUES (?)").run("hidden");
    db.close();

    expect(fs.existsSync(encryption.dbKeyPath())).toBe(true);
    expect(isPlain(dbFile)).toBe(false);

    const again = encryption.openDatabase(dbFile, { readonly: true });
    expect(again.prepare("SELECT value FROM secret").get()).toEqual({ value: "hidden" });
    again.close();
  });

  it("encrypts a legacy plaintext database in place and keeps the rows", () => {
    const plain = new Database(dbFile);
    plain.exec("CREATE TABLE legacy (value TEXT)");
    plain.prepare("INSERT INTO legacy VALUES (?)").run("kept");
    plain.close();
    expect(isPlain(dbFile)).toBe(true);

    const db = encryption.openDatabase(dbFile);
    expect(db.prepare("SELECT value FROM legacy").get()).toEqual({ value: "kept" });
    db.close();
    expect(isPlain(dbFile)).toBe(false);
    expect(fs.existsSync(`${dbFile}.pre-cipher`)).toBe(false);
  });

  it("refuses to start when the encrypted database has no key", () => {
    const db = encryption.openDatabase(dbFile);
    db.exec("CREATE TABLE t (x)");
    db.close();
    fs.rmSync(encryption.dbKeyPath());

    expect(() => encryption.openDatabase(dbFile)).toThrow(/key is missing/);
    expect(fs.existsSync(dbFile)).toBe(true);
  });

  it("refuses a key that does not match the file", () => {
    const db = encryption.openDatabase(dbFile);
    db.exec("CREATE TABLE t (x)");
    db.close();
    fs.writeFileSync(encryption.dbKeyPath(), crypto.randomBytes(32).toString("hex"), {
      mode: 0o600,
    });

    expect(() => encryption.openDatabase(dbFile)).toThrow(/Cannot open|does not match/);
  });
});
