import "server-only";

import { randomUUID } from "node:crypto";
import { getDb } from "@/server/db";
import { acquireLock, heartbeatLock, isLockHeld, releaseLock } from "@/server/jobs/locks";
import { logEvent } from "@/server/lib/log";

export type SyncLockKind = "manual" | "scheduled";

export interface SyncLease {
  (): void;
  owner: string;
  heartbeat: () => boolean;
}

const LOCK_NAME = "sync";
const CREDENTIAL_PREFIX = "sync:credential:";
const TTL_SECONDS = 300;
const MIN_TTL_SECONDS = 60;

export class SyncBusyError extends Error {
  constructor() {
    super("A sync is already running.");
    this.name = "SyncBusyError";
  }
}

function credentialLockName(credentialId: number): string {
  return `${CREDENTIAL_PREFIX}${credentialId}`;
}

/**
 * A single bank connection may run for ten minutes, longer than the five-minute lease. Every holder
 * renews its own lease, so callers cannot forget the heartbeat and a second process cannot take over
 * a sync that is still writing.
 */
function autoHeartbeat(name: string, owner: string, ttlSeconds: number): () => void {
  const timer = setInterval(() => {
    try {
      if (!heartbeatLock(name, owner, ttlSeconds)) {
        // The lease was taken over or expired. The sync cannot be cancelled from this timer, but
        // ops must see that it may now be writing without the lock.
        logEvent("sync.lock_lost", { lock: name });
      }
    } catch {
      // A transient database lock must not take the process down; the next tick retries, and the
      // lease stays valid until its (five-minute) expiry if every retry fails.
    }
  }, 30_000);
  timer.unref();
  return () => clearInterval(timer);
}

/** A caller cannot shrink the lease below the heartbeat grace period and let a second process in. */
function leaseTtl(ttlSeconds: number): number {
  return Math.max(MIN_TTL_SECONDS, Math.trunc(ttlSeconds) || TTL_SECONDS);
}

function hasLiveCredentialLock(): boolean {
  return !!getDb()
    .prepare(
      `SELECT 1 FROM runtime_locks
       WHERE name LIKE 'sync:credential:%' AND expires_at > datetime('now') LIMIT 1`,
    )
    .get();
}

export function isSyncRunning(): boolean {
  return isLockHeld(LOCK_NAME) || hasLiveCredentialLock();
}

/** Returns a leased handle, or null when another process/route already holds the sync mutex. */
export function tryAcquireSync(kind: SyncLockKind, ttlSeconds = TTL_SECONDS): SyncLease | null {
  if (isSyncRunning()) return null;
  const ttl = leaseTtl(ttlSeconds);
  const owner = `sync:${kind}:${process.pid}:${randomUUID()}`;
  /* v8 ignore next -- another process can take the lock between isSyncRunning and here */
  if (!acquireLock(LOCK_NAME, owner, ttl, { kind, pid: process.pid })) return null;
  // Close the race with a per-credential run that passed its check just before we inserted.
  if (hasLiveCredentialLock()) {
    releaseLock(LOCK_NAME, owner);
    return null;
  }
  let released = false;
  const stopHeartbeat = autoHeartbeat(LOCK_NAME, owner, ttl);
  const lease = (() => {
    if (released) return;
    released = true;
    stopHeartbeat();
    releaseLock(LOCK_NAME, owner);
  }) as SyncLease;
  lease.owner = owner;
  lease.heartbeat = () => heartbeatLock(LOCK_NAME, owner, ttl);
  return lease;
}

/**
 * Acquires a lock for one bank/card credential so different providers can sync in parallel
 * while preventing duplicate concurrent scrapes of the same credential.
 */
export function tryAcquireCredentialSync(
  credentialId: number,
  kind: SyncLockKind = "manual",
  ttlSeconds = TTL_SECONDS,
): SyncLease | null {
  if (isLockHeld(LOCK_NAME)) return null;
  const ttl = leaseTtl(ttlSeconds);
  const name = credentialLockName(credentialId);
  const owner = `${name}:${kind}:${process.pid}:${randomUUID()}`;
  if (!acquireLock(name, owner, ttl, { kind, credentialId, pid: process.pid })) return null;
  // A full sync may have taken the global lock between our check and insert.
  if (isLockHeld(LOCK_NAME)) {
    releaseLock(name, owner);
    return null;
  }
  let released = false;
  const stopHeartbeat = autoHeartbeat(name, owner, ttl);
  const lease = (() => {
    if (released) return;
    released = true;
    stopHeartbeat();
    releaseLock(name, owner);
  }) as SyncLease;
  lease.owner = owner;
  lease.heartbeat = () => heartbeatLock(name, owner, ttl);
  return lease;
}
