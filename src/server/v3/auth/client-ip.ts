import fs from "node:fs";
import path from "node:path";
import { parseRemoteAccessMode } from "@/lib/remote-access";
import { dataDir } from "@/server/lib/data-dir";

/**
 * Reads only the remote-access mode without importing the legacy remote-access module (which
 * pulls the SQLite encryption/app-lock stack). `named`/`quick` trust the Cloudflare header for
 * client IP; every other mode uses the first X-Forwarded-For hop.
 */
export function remoteAccessMode(): "off" | "lan" | "named" | "quick" | "proxy" {
  const fromEnv = parseRemoteAccessMode(process.env.PENNY_REMOTE_ACCESS);
  if (fromEnv) return fromEnv;
  try {
    const file = path.join(dataDir(), "remote-access.json");
    if (!fs.existsSync(file)) return "off";
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { mode?: unknown };
    return parseRemoteAccessMode(parsed.mode) ?? "off";
  } catch {
    return "off";
  }
}

export function requestClientIp(request: Request): string {
  const mode = remoteAccessMode();
  if (mode === "named" || mode === "quick") {
    const direct = request.headers.get("cf-connecting-ip")?.trim();
    if (direct) return direct.slice(0, 64);
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);
  return "local";
}
