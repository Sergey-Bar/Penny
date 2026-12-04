// Rotation for the service's stdout/stderr files (out.log, err.log) on macOS and Linux.
// systemd and launchd keep the file descriptor open, so rotation uses copy-then-truncate:
// newer writes continue at the end of the same live file instead of an unlinked inode.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
export const DEFAULT_KEEP = 5;
export const LOG_NAMES = ["out.log", "err.log"];

/**
 * The folder the service writes out.log/err.log to, without needing the unit's env var.
 * @param {string} [platform]
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [home]
 * @returns {string | null}
 */
export function defaultLogDir(platform = process.platform, env = process.env, home = os.homedir()) {
  if (platform === "darwin") return path.join(home, "Library", "Logs", "Penny");
  if (platform === "linux")
    return path.join(env.XDG_STATE_HOME ?? path.join(home, ".local", "state"), "penny", "log");
  return null;
}

/**
 * @param {string} file
 * @param {{ maxBytes?: number, keep?: number }} [options]
 * @returns {boolean}
 */
export function rotateLog(file, { maxBytes = DEFAULT_MAX_BYTES, keep = DEFAULT_KEEP } = {}) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return false;
  }
  if (!stat.isFile() || stat.size <= maxBytes) return false;

  // Shift .4 -> .5, .3 -> .4, ..., .1 -> .2, then copy the live file to .1 and empty it.
  for (let index = keep; index >= 2; index--) {
    const from = `${file}.${index - 1}`;
    const to = `${file}.${index}`;
    try {
      if (fs.existsSync(to)) fs.rmSync(to, { force: true });
      if (fs.existsSync(from)) fs.renameSync(from, to);
    } catch {
      // Best effort: a locked or unreadable archive must not stop the live log rotating.
    }
  }
  try {
    fs.copyFileSync(file, `${file}.1`);
    fs.truncateSync(file, 0);
    return true;
  } catch {
    return false;
  }
}

/** Rotates each named log in `dir`; returns the names that were rotated. */
/**
 * @param {string} dir
 * @param {{ names?: string[], maxBytes?: number, keep?: number }} [options]
 * @returns {string[]}
 */
export function rotateLogs(dir, { names = LOG_NAMES, ...options } = {}) {
  if (!dir) return [];
  return names.filter((name) => rotateLog(path.join(dir, name), options));
}
