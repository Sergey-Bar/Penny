import fs from "node:fs";
import path from "node:path";
import {
  normalizeRemoteHost,
  normalizeTailscaleHost,
  parseRemoteAccessMode,
  resolveClientIp,
  type RemoteAccessMode,
} from "@/lib/remote-access";
import { dataDir } from "@/server/lib/data-dir";

interface RemoteEdgeConfig {
  mode: RemoteAccessMode | "off";
  host: string | null;
}

/**
 * Reads only the remote-access mode and host without importing the legacy remote-access module
 * (which pulls the SQLite encryption/app-lock stack). Only a configured edge proxy — Cloudflare
 * named/quick or a Tailscale Serve host with its marker header — may supply the client IP.
 */
function remoteAccessConfig(): RemoteEdgeConfig {
  const file = (() => {
    try {
      const raw = path.join(dataDir(), "remote-access.json");
      if (!fs.existsSync(raw)) return null;
      const parsed = JSON.parse(fs.readFileSync(raw, "utf8")) as {
        mode?: unknown;
        host?: unknown;
      };
      const mode = parseRemoteAccessMode(parsed.mode) ?? "off";
      const host =
        mode === "proxy" ? normalizeTailscaleHost(parsed.host) : normalizeRemoteHost(parsed.host);
      return { mode, host };
    } catch {
      return null;
    }
  })();
  const fromEnv = parseRemoteAccessMode(process.env.PENNY_REMOTE_ACCESS);
  if (fromEnv) {
    if (fromEnv === "off") return { mode: "off", host: null };
    const rawHost = process.env.PENNY_REMOTE_HOST;
    const envHost =
      fromEnv === "proxy" ? normalizeTailscaleHost(rawHost) : normalizeRemoteHost(rawHost);
    return {
      mode: fromEnv,
      host: envHost ?? (rawHost?.trim() ? null : (file?.host ?? null)),
    };
  }
  return file ?? { mode: "off", host: null };
}

function requestHostMatches(hostHeader: string | null, configuredHost: string | null): boolean {
  if (!hostHeader || !configuredHost) return false;
  const raw = hostHeader.startsWith("[")
    ? hostHeader.slice(0, hostHeader.indexOf("]") + 1)
    : hostHeader.split(":")[0];
  return raw.toLowerCase() === configuredHost.toLowerCase();
}

export function requestClientIp(request: Request): string {
  const remote = remoteAccessConfig();
  return resolveClientIp(request.headers, {
    mode: remote.mode,
    hostMatches: requestHostMatches(request.headers.get("host"), remote.host),
  });
}
