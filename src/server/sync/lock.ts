import "server-only";

import { randomUUID } from "node:crypto";
import {
  acquireRuntimeLock,
  hasLiveCredentialLock,
  heartbeatRuntimeLock,
  isRuntimeLockHeld,
  releaseRuntimeLock,
  type SqlClient,
} from "@penny/db";
import { v3Database } from "@/server/v3/db";
import { logEvent } from "@/server/lib/log";

export type SyncLockKind = "manual" | "scheduled";

export interface SyncLease {
  (): Promise<void>;
  owner: string;
  heartbeat: () => Promise<boolean>;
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
 *
 * The lease lives in PostgreSQL `runtime_locks` (not a session advisory lock) so expiry, takeover
 * and cross-process heartbeats keep the same semantics the SQLite runtime had.
 */
function autoHeartbeat(db: SqlClient, name: string, owner: string, ttlSeconds: number): () => void {
  const timer = setInterval(() => {
    void (async () => {
      try {
        if (!(await heartbeatRuntimeLock(db, name, owner, ttlSeconds))) {
          // The lease was taken over or expired. The sync cannot be cancelled from this timer, but
          // ops must see that it may now be writing without the lock.
          logEvent("sync.lock_lost", { lock: name });
        }
      } catch {
        // A transient database error must not take the process down; the next tick retries, and the
        // lease stays valid until its (five-minute) expiry if every retry fails.
      }
    })();
  }, 30_000);
  timer.unref();
  return () => clearInterval(timer);
}

/** A caller cannot shrink the lease below the heartbeat grace period and let a second process in. */
function leaseTtl(ttlSeconds: number): number {
  return Math.max(MIN_TTL_SECONDS, Math.trunc(ttlSeconds) || TTL_SECONDS);
}

async function hasLiveCredentialLease(db: SqlClient): Promise<boolean> {
  return hasLiveCredentialLock(db);
}

async function isSyncRunningIn(db: SqlClient): Promise<boolean> {
  return (await isRuntimeLockHeld(db, LOCK_NAME)) || hasLiveCredentialLease(db);
}

/**
 * When PostgreSQL is not configured (a non-PG path), keep the caller working with an unlocked
 * no-op lease instead of throwing; the PG lease is always used when v3Database() is present.
 */
function fallbackLease(owner: string): SyncLease {
  const lease = (async () => {}) as SyncLease;
  lease.owner = owner;
  lease.heartbeat = async () => true;
  return lease;
}

export async function isSyncRunning(): Promise<boolean> {
  const db = v3Database();
  if (!db) return false;
  return isSyncRunningIn(db);
}

/** Returns a leased handle, or null when another process/route already holds the sync mutex. */
export async function tryAcquireSync(
  kind: SyncLockKind,
  ttlSeconds = TTL_SECONDS,
): Promise<SyncLease | null> {
  const ttl = leaseTtl(ttlSeconds);
  const owner = `sync:${kind}:${process.pid}:${randomUUID()}`;
  const db = v3Database();
  if (!db) return fallbackLease(owner);
  if (await isSyncRunningIn(db)) return null;
  /* v8 ignore next -- another process can take the lock between isSyncRunning and here */
  if (!(await acquireRuntimeLock(db, LOCK_NAME, owner, ttl, { kind, pid: process.pid })))
    return null;
  // Close the race with a per-credential run that passed its check just before we inserted.
  if (await hasLiveCredentialLease(db)) {
    await releaseRuntimeLock(db, LOCK_NAME, owner);
    return null;
  }
  let released = false;
  const stopHeartbeat = autoHeartbeat(db, LOCK_NAME, owner, ttl);
  const lease = (async () => {
    if (released) return;
    released = true;
    stopHeartbeat();
    await releaseRuntimeLock(db, LOCK_NAME, owner);
  }) as SyncLease;
  lease.owner = owner;
  lease.heartbeat = () => heartbeatRuntimeLock(db, LOCK_NAME, owner, ttl);
  return lease;
}

/**
 * Acquires a lock for one bank/card credential so different providers can sync in parallel
 * while preventing duplicate concurrent scrapes of the same credential.
 */
export async function tryAcquireCredentialSync(
  credentialId: number,
  kind: SyncLockKind = "manual",
  ttlSeconds = TTL_SECONDS,
): Promise<SyncLease | null> {
  const ttl = leaseTtl(ttlSeconds);
  const name = credentialLockName(credentialId);
  const owner = `${name}:${kind}:${process.pid}:${randomUUID()}`;
  const db = v3Database();
  if (!db) return fallbackLease(owner);
  if (await isRuntimeLockHeld(db, LOCK_NAME)) return null;
  if (!(await acquireRuntimeLock(db, name, owner, ttl, { kind, credentialId, pid: process.pid })))
    return null;
  // A full sync may have taken the global lock between our check and insert.
  if (await isRuntimeLockHeld(db, LOCK_NAME)) {
    await releaseRuntimeLock(db, name, owner);
    return null;
  }
  let released = false;
  const stopHeartbeat = autoHeartbeat(db, name, owner, ttl);
  const lease = (async () => {
    if (released) return;
    released = true;
    stopHeartbeat();
    await releaseRuntimeLock(db, name, owner);
  }) as SyncLease;
  lease.owner = owner;
  lease.heartbeat = () => heartbeatRuntimeLock(db, name, owner, ttl);
  return lease;
}
