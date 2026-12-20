import fs from "node:fs";
import path from "node:path";
import { DomainError } from "@penny/db";
import { dataDir } from "@/server/lib/data-dir";

let cached: Buffer | null = null;

function parseKey(value: string): Buffer | null {
  const trimmed = value.trim();
  if (/^[0-9a-f]{64}$/i.test(trimmed)) return Buffer.from(trimmed, "hex");
  try {
    const decoded = Buffer.from(trimmed, "base64");
    return decoded.length === 32 ? decoded : null;
  } catch {
    return null;
  }
}

/**
 * Loads the at-rest key for v3 auth secrets (TOTP). The environment variable wins for Core Server
 * and tests; otherwise the same owner-only .encryption-key file the v2.2 data dir uses is read,
 * without importing the SQLite layer.
 */
export function platformDataKey(): Buffer {
  if (cached) return cached;
  for (const name of ["PENNY_V3_DATA_KEY", "PENNY_DATA_KEY"]) {
    const raw = process.env[name];
    if (!raw) continue;
    const parsed = parseKey(raw);
    if (!parsed) {
      throw new DomainError(
        `${name} must be a 32-byte key (base64 or 64 hex characters)`,
        "internal",
        500,
      );
    }
    cached = parsed;
    return parsed;
  }
  const candidates = [
    path.join(dataDir(), ".encryption-key"),
    path.join(process.cwd(), "data", ".encryption-key"),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const parsed = parseKey(fs.readFileSync(file, "utf8"));
    if (parsed) {
      cached = parsed;
      return parsed;
    }
  }
  throw new DomainError(
    "Encryption key is not configured for two-factor authentication",
    "internal",
    500,
  );
}
