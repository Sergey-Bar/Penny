import "server-only";

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface ConnectorManifest {
  id: string;
  name: string;
  version: string;
  entry: string;
  permissions: string[];
}

function connectorsRoot(): string {
  return path.resolve(
    process.env.PENNY_CONNECTORS_DIR || path.join(process.cwd(), "data", "connectors"),
  );
}

function safeEntry(manifest: ConnectorManifest, root: string): string {
  if (!/^[a-z0-9][a-z0-9_-]{1,40}$/i.test(manifest.id)) throw new Error("Invalid connector id");
  if (!manifest.entry || path.isAbsolute(manifest.entry))
    throw new Error("Invalid connector entry");
  const resolved = path.resolve(root, manifest.id, manifest.entry);
  const inside = path.resolve(root, manifest.id) + path.sep;
  if (!resolved.startsWith(inside)) throw new Error("Connector entry escapes its folder");
  if (!fs.existsSync(resolved)) throw new Error("Connector entry is missing");
  return resolved;
}

/** Lists installed local connectors from manifests only; nothing is fetched from the network. */
export function listLocalConnectors(): ConnectorManifest[] {
  const root = connectorsRoot();
  if (!fs.existsSync(root)) return [];
  const out: ConnectorManifest[] = [];
  for (const id of fs.readdirSync(root)) {
    const file = path.join(root, id, "manifest.json");
    if (!fs.existsSync(file)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<ConnectorManifest>;
      if (typeof raw.id !== "string" || raw.id !== id || typeof raw.entry !== "string") continue;
      out.push({
        id,
        name: String(raw.name ?? id),
        version: String(raw.version ?? "0.0.0"),
        entry: raw.entry,
        permissions: Array.isArray(raw.permissions)
          ? raw.permissions.filter((p): p is string => typeof p === "string")
          : [],
      });
    } catch {
      // Ignore a broken manifest instead of crashing the app.
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export interface ConnectorContext {
  connectorId: string;
  permissions: string[];
  fetch: typeof fetch;
}

/**
 * Runs an explicitly registered local connector module. Least privilege: the module receives only its
 * declared permissions and a fetch that is disabled unless the manifest declares "network". The
 * connector never bypasses the source registry and is never auto-loaded from the network.
 */
export async function runLocalConnector(
  id: string,
  input: Record<string, unknown>,
  options: { timeoutMs?: number } = {},
): Promise<unknown> {
  const root = connectorsRoot();
  const manifest = listLocalConnectors().find((item) => item.id === id);
  if (!manifest) throw new Error("Connector is not installed");
  if (/^https?:\/\//i.test(manifest.entry)) throw new Error("Remote connector code is not allowed");
  const entry = safeEntry(manifest, root);
  const networkAllowed = manifest.permissions.includes("network");
  const disabledFetch: typeof fetch = async () => {
    throw new Error("Network permission not granted to connector");
  };
  const context: ConnectorContext = {
    connectorId: manifest.id,
    permissions: [...manifest.permissions],
    fetch: networkAllowed ? fetch : disabledFetch,
  };
  const mod = (await import(pathToFileURL(entry).href)) as {
    run?: (input: Record<string, unknown>, context: ConnectorContext) => Promise<unknown> | unknown;
  };
  if (typeof mod.run !== "function") throw new Error("Connector must export run()");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(mod.run(input, context)),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Connector timed out")),
          options.timeoutMs ?? 10_000,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
