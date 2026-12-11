import "server-only";

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { assertKeyFileMode, shred, writeOwnerOnly } from "./owner-only-file";

export type KeyScope = "encryption" | "database";
type KeyStoreId = "file" | "macos" | "windows";

export interface KeyPaths {
  /** The owner-only file used by the file fallback and by older installs. */
  file: string;
  /** A pre-PENNY_DATA_DIR location that may hold this install's key. */
  legacyFile?: string;
}

interface StoredKey {
  hex: string;
  source: "os" | "file";
}

export interface KeyStore {
  readonly id: KeyStoreId;
  /** The key as currently stored, without adopting a legacy file. */
  peek(): string | null;
  read(): StoredKey | null;
  write(hex: string): void;
  remove(): void;
}

const KEY_HEX = /^[0-9a-f]{64}$/i;
const SERVICE = "penny";

export function isValidKeyHex(value: string): boolean {
  return KEY_HEX.test(value.trim());
}

/** Owner-only file backend. Also the Docker fallback: the key stays in the data volume. */
export function fileKeyStore(paths: KeyPaths): KeyStore {
  const peekFile = (file: string): string | null => {
    if (!fs.existsSync(file)) return null;
    assertKeyFileMode(fs.statSync(file), file);
    return fs.readFileSync(file, "utf8").trim();
  };
  return {
    id: "file",
    peek() {
      return peekFile(paths.file);
    },
    read() {
      const current = peekFile(paths.file);
      if (current) return { hex: current, source: "file" };
      const legacy = paths.legacyFile;
      if (!legacy) return null;
      const hex = peekFile(legacy);
      if (!hex) return null;
      // Adopt the old ./data location, as the pre-keychain code did.
      writeOwnerOnly(paths.file, hex);
      return { hex, source: "file" };
    },
    write(hex) {
      fs.mkdirSync(path.dirname(paths.file), { recursive: true });
      writeOwnerOnly(paths.file, hex);
    },
    remove() {
      // The legacy location is another install's unless the caller proves otherwise; see
      // shredLegacyKey in app-lock, which removes it only when it holds this install's key.
      if (fs.existsSync(paths.file)) shred(paths.file);
    },
  };
}

/* v8 ignore start -- macOS/Windows providers run on real devices, not in the unit suite */
function macKeyStore(scope: KeyScope): KeyStore {
  const bin = "/usr/bin/security";
  const peek = (): string | null => {
    try {
      const hex = execFileSync(bin, ["find-generic-password", "-s", SERVICE, "-a", scope, "-w"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
      return hex || null;
    } catch (error) {
      // Exit 44 is "the specified item could not be found in the keychain"; anything else is real.
      if ((error as { status?: number }).status === 44) return null;
      throw error;
    }
  };
  return {
    id: "macos",
    peek,
    read() {
      const hex = peek();
      return hex ? { hex, source: "os" } : null;
    },
    write(hex) {
      execFileSync(bin, ["add-generic-password", "-U", "-s", SERVICE, "-a", scope, "-w", hex], {
        stdio: "ignore",
      });
    },
    remove() {
      try {
        execFileSync(bin, ["delete-generic-password", "-s", SERVICE, "-a", scope], {
          stdio: "ignore",
        });
      } catch (error) {
        if ((error as { status?: number }).status !== 44) throw error;
      }
    },
  };
}

function powershell(): string {
  return path.join(
    process.env.SystemRoot ?? "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
}

const WIN_VAULT =
  "[Windows.Security.Credentials.PasswordVault,Windows.Security.Credentials,ContentType=WindowsRuntime] | Out-Null;";
const WIN_NEW = "New-Object Windows.Security.Credentials.PasswordVault";

function windowsKeyStore(scope: KeyScope): KeyStore {
  const run = (script: string) =>
    execFileSync(powershell(), ["-NoProfile", "-NonInteractive", "-Command", script], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
      timeout: 15_000,
    });
  const peek = (): string | null => {
    try {
      const hex = run(
        `${WIN_VAULT}$v=${WIN_NEW};try{$c=$v.Retrieve('${SERVICE}','${scope}');$c.RetrievePassword();[Console]::Out.Write($c.Password)}catch{exit 44}`,
      ).trim();
      return hex || null;
    } catch (error) {
      if ((error as { status?: number }).status === 44) return null;
      throw error;
    }
  };
  return {
    id: "windows",
    peek,
    read() {
      const hex = peek();
      return hex ? { hex, source: "os" } : null;
    },
    write(hex) {
      run(
        `${WIN_VAULT}$v=${WIN_NEW};try{$c=$v.Retrieve('${SERVICE}','${scope}');$v.Remove($c)}catch{};$v.Add((New-Object Windows.Security.Credentials.PasswordCredential('${SERVICE}','${scope}','${hex}')))`,
      );
    },
    remove() {
      try {
        run(
          `${WIN_VAULT}$v=${WIN_NEW};try{$c=$v.Retrieve('${SERVICE}','${scope}');$v.Remove($c)}catch{}`,
        );
      } catch {
        // Nothing to remove, or Credential Locker is unavailable: the file fallback is removed below.
      }
    },
  };
}

const availability = new Map<string, boolean>();

function windowsAvailable(): boolean {
  if (!availability.has("windows")) {
    let ok = false;
    try {
      const out = execFileSync(
        powershell(),
        ["-NoProfile", "-NonInteractive", "-Command", `${WIN_VAULT}Write-Output 'OK'`],
        {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
          windowsHide: true,
          timeout: 10_000,
        },
      );
      ok = out.includes("OK");
    } catch {
      ok = false;
    }
    availability.set("windows", ok);
  }
  return availability.get("windows") === true;
}
/* v8 ignore stop */

/** Tests that need a real keychain probe can clear the cached answer between cases. */
export function resetKeyStoreCache(): void {
  availability.clear();
}

function keychainAllowed(): boolean {
  if (process.env.PENNY_KEYCHAIN === "off") return false;
  // Test runs use the file backend so a suite never reads or writes the developer's login keychain.
  if (process.env.NODE_ENV === "test" || process.env.VITEST) return false;
  return true;
}

/**
 * OS keychain with a file fallback. A read error is rethrown instead of silently falling back:
 * generating a new key while the database exists would make the saved data unreadable. A write
 * error falls back to the owner-only file, so a restricted Credential Locker cannot brick setup.
 */
export function createResilientKeyStore(paths: KeyPaths, store: KeyStore): KeyStore {
  let disabled = false;
  const fallback = () => fileKeyStore(paths);
  return {
    get id() {
      return disabled ? "file" : store.id;
    },
    peek() {
      if (!disabled) {
        const hex = store.peek();
        if (hex) return hex;
      }
      return fallback().peek();
    },
    read() {
      if (!disabled) {
        const hex = store.peek();
        if (hex) return { hex, source: "os" };
      }
      return fallback().read();
    },
    write(hex) {
      if (!disabled) {
        try {
          store.write(hex);
          return;
        } catch (error) {
          disabled = true;
          console.warn(
            `[security] could not write the ${store.id} keychain, using the owner-only file:`,
            error instanceof Error ? error.message : error,
          );
        }
      }
      fallback().write(hex);
    },
    remove() {
      try {
        store.remove();
      } catch {
        // Best effort: the file fallback is always removed.
      }
      fallback().remove();
    },
  };
}

/**
 * Windows Credential Locker and macOS Keychain hold the key when available; Docker, Linux and
 * restricted environments use the owner-only file in the data volume. Set `PENNY_KEYCHAIN=off`
 * to force the file backend on a desktop.
 */
export function selectKeyStore(scope: KeyScope, paths: KeyPaths): KeyStore {
  /* v8 ignore next 8 -- platform selection is exercised by the device matrix */
  if (keychainAllowed()) {
    if (process.platform === "darwin" && fs.existsSync("/usr/bin/security")) {
      return createResilientKeyStore(paths, macKeyStore(scope));
    }
    if (process.platform === "win32" && windowsAvailable()) {
      return createResilientKeyStore(paths, windowsKeyStore(scope));
    }
  }
  return fileKeyStore(paths);
}
