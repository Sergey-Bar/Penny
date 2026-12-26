import "server-only";

import { execFile } from "node:child_process";
import fs from "node:fs";

export class LocalOcrUnavailableError extends Error {
  readonly code = "local_ocr_unavailable";
}

/** The local OCR binary is optional and explicitly configured; there is no default model. */
export function localOcrBinary(): string | null {
  const configured = process.env.PENNY_LOCAL_OCR_BIN?.trim();
  if (!configured) return null;
  try {
    const stat = fs.statSync(configured);
    if (!stat.isFile()) return null;
    return fs.realpathSync(configured);
  } catch {
    return null;
  }
}

export function localOcrAvailable(): boolean {
  return localOcrBinary() !== null;
}

/**
 * Runs the configured local OCR program on image bytes via stdin and returns stdout text.
 * No network or cloud call happens here; a missing/failed binary reports unavailable.
 */
export function runLocalOcr(bytes: Uint8Array, timeoutMs = 15_000): Promise<string> {
  const binary = localOcrBinary();
  if (!binary) return Promise.reject(new LocalOcrUnavailableError("Local OCR is not available"));
  return new Promise((resolve, reject) => {
    const child = execFile(
      binary,
      [],
      { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, encoding: "utf8" },
      (error, stdout) => {
        if (error) {
          reject(new LocalOcrUnavailableError("Local OCR failed"));
          return;
        }
        resolve(String(stdout ?? "").trim());
      },
    );
    child.stdin?.end(Buffer.from(bytes));
  });
}
