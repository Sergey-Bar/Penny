import "server-only";

import crypto from "crypto";
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

/**
 * Writes a secret file only its owner can read: mode 0600, and on Windows (where mode bits mean
 * nothing and the file would inherit the folder's ACL) an ACL holding the current user alone.
 */
export function writeOwnerOnly(file: string, content: string): void {
  fs.writeFileSync(file, content, { mode: 0o600 });
  if (process.platform !== "win32") {
    // The mode above applies only when the file is created.
    fs.chmodSync(file, 0o600);
    return;
  }
  try {
    execFileSync(
      path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "icacls.exe"),
      // Drop what the folder passed down, grant the owner, and remove the broad groups by SID (their
      // names are localised): Everyone, Authenticated Users, Users. With inheritance removed,
      // the owner's entry is the only one left: SYSTEM and Administrators get none (an admin can still take ownership).
      [
        file,
        "/inheritance:r",
        "/grant:r",
        `${os.userInfo().username}:F`,
        "/remove:g",
        "*S-1-1-0",
        "*S-1-5-11",
        "*S-1-5-32-545",
      ],
      { stdio: "ignore", windowsHide: true },
    );
  } catch (err) {
    console.warn(
      `[security] could not restrict ${file} to the current user:`,
      err instanceof Error ? err.message : err,
    );
  }
}

export function assertKeyFileMode(stat: fs.Stats, file: string): void {
  // POSIX-only. Windows NTFS ACLs don't map to mode bits meaningfully,
  // so skip there: writeOwnerOnly sets a current-user-only ACL when the file is written.
  if (process.platform === "win32") return;

  const mode = stat.mode & 0o777;
  if (mode !== 0o600) {
    throw new Error(
      `Refusing to read encryption key: ${file} has mode ${mode.toString(8).padStart(3, "0")}, expected 600. ` +
        `Fix with: chmod 600 ${file}`,
    );
  }
}

/** Overwrites a file with random bytes before unlinking it. Best effort on SSDs and copy-on-write disks. */
export function shred(file: string): void {
  if (!fs.existsSync(file)) return;
  const size = fs.statSync(file).size;
  const fd = fs.openSync(file, "r+");
  try {
    fs.writeSync(fd, crypto.randomBytes(Math.max(size, 64)), 0, Math.max(size, 64), 0);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.unlinkSync(file);
}
