import "server-only";

import {
  COMPANION_CACHE_WINDOW_MS,
  companionSnapshotSchema,
  type CompanionSnapshot,
} from "@penny/contracts";
import { getCompanionSnapshot, type SqlClient } from "@penny/db";

interface CacheEntry {
  expiresAt: number;
  from: string;
  to: string;
  etag: string;
  serialized: string;
  snapshot: CompanionSnapshot;
}

declare global {
  var __pennyCompanionSnapshotCache: Map<string, CacheEntry> | undefined;
}

function cache(): Map<string, CacheEntry> {
  return (globalThis.__pennyCompanionSnapshotCache ??= new Map());
}

export function clearCompanionSnapshotCache(): void {
  cache().clear();
}

export interface CompanionSnapshotResult {
  snapshot: CompanionSnapshot;
  etag: string;
  serialized: string;
}

/**
 * Short per-workspace cache (12 seconds) in front of the canonical snapshot service. The ETag is
 * derived from the content revision, so an unchanged household keeps returning 304.
 */
export async function getCachedCompanionSnapshot(
  client: SqlClient,
  workspaceId: string,
  range: { from: string; to: string },
  now: number = Date.now(),
): Promise<CompanionSnapshotResult> {
  const key = `${workspaceId}:${range.from}:${range.to}`;
  const hit = cache().get(key);
  if (hit && hit.expiresAt > now) {
    return { snapshot: hit.snapshot, etag: hit.etag, serialized: hit.serialized };
  }
  const raw = await getCompanionSnapshot(client, workspaceId, range);
  const parsed = companionSnapshotSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("companion snapshot failed its closed schema");
  }
  const snapshot = parsed.data;
  const etag = `"${snapshot.revision}"`;
  const serialized = JSON.stringify(snapshot);
  cache().set(key, {
    expiresAt: now + COMPANION_CACHE_WINDOW_MS,
    from: range.from,
    to: range.to,
    etag,
    serialized,
    snapshot,
  });
  return { snapshot, etag, serialized };
}
