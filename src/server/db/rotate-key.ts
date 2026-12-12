import "server-only";

import crypto from "node:crypto";
import { getDb } from "@/server/db";
import { shred, writeOwnerOnly } from "@/server/lib/owner-only-file";
import {
  databaseKey,
  databaseKeyStore,
  rekeyBackupFiles,
  resolvePendingRotation,
  rotationJournalPath,
} from "./encryption";

export interface DatabaseKeyRotation {
  rotatedAt: string;
  rekeyedBackups: number;
  keptOldKeyBackups: number;
}

/**
 * Rotates the SQLCipher database key and re-wraps the local snapshots under it.
 *
 * A journal holding both keys is written before the rekey, so a crash is completed by
 * `resolvePendingRotation` on the next start instead of leaving an unreadable database. The
 * portable backup carries its own key copy, so old portable backups stay restorable.
 */
export function rotateDatabaseKey(): DatabaseKeyRotation {
  resolvePendingRotation();
  const oldKey = databaseKey();
  const newKey = crypto.randomBytes(32).toString("hex");

  writeOwnerOnly(rotationJournalPath(), JSON.stringify({ oldKey, newKey }));

  const db = getDb();
  try {
    db.pragma(`rekey = "x'${newKey}'"`);
  } catch (error) {
    shred(rotationJournalPath());
    throw error;
  }

  try {
    // The live file is already under the new key: if the key store cannot take it, put the old
    // key back before failing, so the database never needs a key the store does not have.
    databaseKeyStore().write(newKey);
  } catch (error) {
    try {
      db.pragma(`rekey = "x'${oldKey}'"`);
    } catch {
      // The journal still holds both keys; startup will finish the rotation or refuse to start.
      throw error;
    }
    shred(rotationJournalPath());
    throw new Error(
      `[db] The new database key could not be stored; the old key was restored. ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  const backups = rekeyBackupFiles(oldKey, newKey);
  shred(rotationJournalPath());
  return {
    rotatedAt: new Date().toISOString(),
    rekeyedBackups: backups.rekeyed,
    keptOldKeyBackups: backups.keptOldKey,
  };
}
