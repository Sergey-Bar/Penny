import * as SQLite from "expo-sqlite";
import { companionSnapshotSchema, type CompanionSnapshot } from "@penny/contracts";

type CacheDatabase = ReturnType<typeof SQLite.openDatabaseSync>;

let cacheDb: CacheDatabase | null = null;

function keyToHex(key: Uint8Array): string {
  if (key.length !== 32) throw new Error("cache key must be 32 bytes");
  return Array.from(key, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Opens the SQLCipher-encrypted cache and fails closed when SQLCipher is not present in the
 * native build (`PRAGMA cipher_version` must return a value before any schema is created).
 */
export function openEncryptedCache(key: Uint8Array): CacheDatabase {
  if (cacheDb) return cacheDb;
  const database = SQLite.openDatabaseSync("penny-companion-cache.db", {
    useSQLCipher: true,
  } as SQLite.SQLiteOpenOptions);
  database.execSync(`PRAGMA key = "x'${keyToHex(key)}'";`);
  let version: unknown;
  try {
    version = database.getFirstSync("PRAGMA cipher_version");
  } catch {
    version = null;
  }
  const hasCipher =
    version != null &&
    typeof version === "object" &&
    Object.values(version as Record<string, unknown>).some(
      (value) => typeof value === "string" && value.trim().length > 0,
    );
  if (!hasCipher) {
    try {
      database.closeSync();
    } catch {
      // ignore close failure
    }
    throw new Error("sqlcipher_unavailable");
  }
  database.execSync(
    "CREATE TABLE IF NOT EXISTS snapshot_cache (id INTEGER PRIMARY KEY CHECK (id = 0), etag TEXT, payload TEXT NOT NULL, saved_at INTEGER NOT NULL);",
  );
  cacheDb = database;
  return database;
}

export function closeEncryptedCache(): void {
  if (!cacheDb) return;
  try {
    cacheDb.closeSync();
  } finally {
    cacheDb = null;
  }
}

export function readCachedSnapshot(): {
  snapshot: CompanionSnapshot;
  etag: string | null;
  savedAt: number;
} | null {
  if (!cacheDb) return null;
  try {
    const row = cacheDb.getFirstSync<{ etag: string | null; payload: string; saved_at: number }>(
      "SELECT etag, payload, saved_at FROM snapshot_cache WHERE id = 0",
    );
    if (!row) return null;
    const parsed = companionSnapshotSchema.safeParse(JSON.parse(row.payload));
    if (!parsed.success) return null;
    return { snapshot: parsed.data, etag: row.etag, savedAt: row.saved_at };
  } catch {
    return null;
  }
}

export function writeCachedSnapshot(
  snapshot: CompanionSnapshot,
  etag: string | null,
  savedAt: number,
): void {
  if (!cacheDb) return;
  cacheDb.runSync(
    "INSERT INTO snapshot_cache (id, etag, payload, saved_at) VALUES (0, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET etag = excluded.etag, payload = excluded.payload, saved_at = excluded.saved_at",
    etag,
    JSON.stringify(snapshot),
    savedAt,
  );
}

export function clearCachedSnapshot(): void {
  if (!cacheDb) return;
  cacheDb.runSync("DELETE FROM snapshot_cache WHERE id = 0");
}
