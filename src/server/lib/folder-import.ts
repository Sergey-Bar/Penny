import "server-only";

import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  applyMerchantRulesToSyncRun,
  applyRulesToSyncRun,
  countBatchCategories,
  flagBatchForReview,
  getImportGlobalSetting,
  hasImportWorkspaceSettingIn,
  insertFileImport,
  listImportStatementAccounts,
  listImportWorkspaces,
  setImportGlobalSetting,
  storedForImport,
  type SqlClient,
} from "@penny/db";
import { isKeyLocked } from "@/server/lib/encryption";
import { dataDir } from "@/server/lib/data-dir";
import { validateDir } from "@/server/lib/legacy-export";
import { upsertPendingFile } from "@/server/db/queries/imports";
import { requireV3Database } from "@/server/v3/db";
import { enqueueJob } from "@/server/jobs/queue";
import { parseBackendMode, type BackendMode } from "@/lib/backend-v2";
import {
  IMPORT_EXTS,
  markDuplicates,
  MAX_IMPORT_ROWS,
  statementRows,
  type ImportRow,
} from "@/lib/file-import";
import { IMPORT_LIMITS } from "@/lib/import/types";
import { detectKind } from "@/server/lib/transfers";

const GLOBAL_WORKSPACE = "1";

async function backendModeForWorkspace(
  workspaceId: number,
  client: SqlClient,
): Promise<BackendMode> {
  const env = parseBackendMode(process.env.PENNY_BACKEND_V2);
  if (env) return env;
  const { getWorkspaceSetting } = await import("@penny/db");
  const workspace = parseBackendMode(
    await getWorkspaceSetting(client, String(workspaceId), "backend_v2"),
  );
  if (workspace) return workspace;
  return (
    parseBackendMode(await getImportGlobalSetting(client, GLOBAL_WORKSPACE, "backend_v2")) ?? "off"
  );
}

async function backendIsActive(client: SqlClient): Promise<boolean> {
  const env = parseBackendMode(process.env.PENNY_BACKEND_V2);
  if (env) return env !== "off";
  const global = parseBackendMode(
    await getImportGlobalSetting(client, GLOBAL_WORKSPACE, "backend_v2"),
  );
  if (global === "shadow" || global === "on") return true;
  return hasImportWorkspaceSettingIn(client, GLOBAL_WORKSPACE, "backend_v2", ["shadow", "on"]);
}

/** Dedupe against stored rows, insert, then the same merchant memory and rules a bank sync gets. Shared by /api/import and the folder scan. */
export async function saveStatementImport(
  workspaceId: number,
  account: string,
  rows: ImportRow[],
  dryRun = false,
  source: "bank" | "card" = "bank",
  fileName: string | null = null,
  currency = "ILS",
  client: SqlClient = requireV3Database(),
) {
  const dates = rows.map((r) => r.date).sort((a, b) => a.localeCompare(b));
  const stored = dates.length
    ? await storedForImport(client, String(workspaceId), {
        account,
        from: dates[0],
        to: dates[dates.length - 1],
        source,
        currency,
      })
    : [];
  const marked = markDuplicates(rows, stored);
  const fresh = marked.filter((r) => !r.duplicate);
  const duplicates = marked.length - fresh.length;
  if (dryRun || fresh.length === 0) {
    return {
      ready: fresh.length,
      duplicates,
      added: 0,
      batchId: null as number | null,
      categorized: 0,
      needsReview: 0,
    };
  }
  const { batchId, added } = await insertFileImport(client, String(workspaceId), {
    account,
    rows: fresh,
    source,
    fileName,
    currency,
    kindFor: (description, amount, cardExplainsBill) =>
      detectKind(description, source === "card" ? "isracard" : "hapoalim", amount, {
        cardExplainsBill,
      }),
  });
  await applyMerchantRulesToSyncRun(client, String(workspaceId), batchId);
  await applyRulesToSyncRun(client, String(workspaceId), batchId);
  // Whatever the rules did not cover waits in the review queue instead of sitting invisible.
  const needsReview = await flagBatchForReview(client, String(workspaceId), batchId);
  const { categorized } = await countBatchCategories(client, String(workspaceId), batchId);
  return {
    ready: fresh.length,
    duplicates: duplicates + fresh.length - added,
    added,
    batchId: batchId as number | null,
    categorized,
    needsReview,
  };
}

// ---- pure file handling (tested) ----

/** Browser partial downloads and Office lock files. */
const isTemp = (name: string) =>
  name.startsWith("~$") ||
  name.startsWith(".") ||
  /\.(crdownload|part|partial|tmp|download)$/i.test(name);
export const isImportable = (name: string) =>
  !isTemp(name) && IMPORT_EXTS.includes(path.extname(name).toLowerCase());

export type Seen = Record<string, string>; // file name -> "size:mtimeMs" from the previous scan

/** Supported files in dir (top level only) whose size and mtime did not change since the last scan. Returns them plus the new snapshot. */
export function pickStableFiles(dir: string, prev: Seen): { ready: string[]; seen: Seen } {
  const seen: Seen = {};
  const ready: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isFile() || !isImportable(e.name)) continue;
    const st = fs.statSync(path.join(dir, e.name));
    if (st.size > IMPORT_LIMITS.maxFileBytes) continue;
    const sig = `${st.size}:${st.mtimeMs}`;
    seen[e.name] = sig;
    if (st.size > 0 && prev[e.name] === sig) ready.push(e.name);
  }
  return { ready, seen };
}

/** Moves dir/name into dir/sub/, never overwriting: a taken name gets " (2)", " (3)"… Returns the new path. */
export function moveInto(
  dir: string,
  name: string,
  sub: "imported" | "failed",
  note?: string,
): string {
  const target = path.join(dir, sub);
  fs.mkdirSync(target, { recursive: true });
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let dest = path.join(target, name);
  for (let n = 2; fs.existsSync(dest); n++) dest = path.join(target, `${stem} (${n})${ext}`);
  fs.renameSync(path.join(dir, name), dest);
  if (note) fs.writeFileSync(`${dest}.error.txt`, note, "utf8");
  return dest;
}

/** Subfolder for one account, e.g. "max (1234)". The account number in brackets is what the scan reads back. */
export function folderNameFor(a: {
  accountNumber: string;
  label: string | null;
  provider: string;
}): string {
  const name = `${a.label || a.provider} (${a.accountNumber})`;
  return name
    .replace(/[<>:"/\|?*\u0000-\u001f]/g, "-")
    .trim()
    .slice(0, 80);
}

/** Account for a subfolder: the number in trailing brackets, else the folder name itself (a new account, e.g. a pension fund). */
export function accountForFolder(name: string): string {
  return (/\(([^()]+)\)\s*$/.exec(name)?.[1] ?? name).trim().slice(0, 40);
}

/**
 * Workspace for a top-level subfolder: its name (any case) or "workspace-<id>".
 * null: asks for a workspace that does not exist. undefined: not a workspace folder, so an account folder.
 */
export function workspaceForFolder(
  name: string,
  workspaces: { id: number; name: string }[],
): number | null | undefined {
  const byId = /^workspace-(\d+)$/i.exec(name.trim());
  if (byId) return workspaces.find((w) => w.id === Number(byId[1]))?.id ?? null;
  const lower = name.trim().toLowerCase();
  return workspaces.find((w) => w.name.trim().toLowerCase() === lower)?.id;
}

const SKIP_DIRS = new Set(["imported", "failed"]);

// ---- settings + scan ----

export interface FolderImportConfig {
  enabled: boolean;
  dir: string;
  defaultDir: string;
  account: string;
  minutes: number;
  lastScanAt: string | null;
  lastAddedAt: string | null;
  totalAdded: number;
  status: "ok" | "locked" | "error" | null;
  error: string | null;
  history: { at: string; file: string; added: number; duplicates: number; error: string | null }[];
}

const KEY = "folder_import";
const SEEN = "folder_import_seen";
export const defaultImportDir = () => path.join(dataDir(), "import");
const DEFAULT_ACCOUNT = "תיקיית ייבוא";
const parsedMinutes = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};
const clampMinutes = (n: unknown) => {
  const value = parsedMinutes(n);
  return value == null ? 5 : Math.min(60, Math.max(1, Math.round(value)));
};

export async function getFolderImportConfig(
  client: SqlClient = requireV3Database(),
): Promise<FolderImportConfig> {
  let s: Partial<FolderImportConfig> = {};
  try {
    s = JSON.parse((await getImportGlobalSetting(client, GLOBAL_WORKSPACE, KEY)) ?? "{}");
  } catch {
    // Unreadable stored value: start from the default.
  }
  const defaultDir = defaultImportDir();
  return {
    enabled: s.enabled !== false, // on by default: dropping a statement in the folder should just work
    dir: typeof s.dir === "string" && s.dir ? s.dir : defaultDir,
    defaultDir,
    account: typeof s.account === "string" && s.account.trim() ? s.account : DEFAULT_ACCOUNT,
    minutes: clampMinutes(s.minutes ?? 5),
    lastScanAt: s.lastScanAt ?? null,
    lastAddedAt: s.lastAddedAt ?? null,
    totalAdded: s.totalAdded ?? 0,
    status: s.status ?? null,
    error: s.error ?? null,
    history: Array.isArray(s.history) ? s.history : [],
  };
}

/** After a restore: a folder path from someone else's backup is not trusted, so go back to the default. */
export async function resetFolderImportDir(
  client: SqlClient = requireV3Database(),
): Promise<FolderImportConfig> {
  return save({ ...(await getFolderImportConfig(client)), dir: defaultImportDir() }, client);
}

async function save(c: FolderImportConfig, client: SqlClient): Promise<FolderImportConfig> {
  const { defaultDir: _d, ...rest } = c;
  await setImportGlobalSetting(client, GLOBAL_WORKSPACE, KEY, JSON.stringify(rest));
  return getFolderImportConfig(client);
}

export async function updateFolderImportConfig(
  patch: {
    enabled?: boolean;
    dir?: string;
    account?: string;
    minutes?: number;
  },
  client: SqlClient = requireV3Database(),
): Promise<FolderImportConfig> {
  const c = await getFolderImportConfig(client);
  if (patch.dir !== undefined && typeof patch.dir !== "string") throw new Error("notAbsolute");
  if (patch.account !== undefined && typeof patch.account !== "string")
    throw new Error("invalidAccount");
  if (patch.enabled !== undefined && typeof patch.enabled !== "boolean")
    throw new Error("invalidEnabled");
  if (
    patch.minutes !== undefined &&
    typeof patch.minutes !== "number" &&
    typeof patch.minutes !== "string"
  )
    throw new Error("invalidMinutes");
  if (patch.dir !== undefined) {
    c.dir = validateDir(patch.dir);
    fs.mkdirSync(c.dir, { recursive: true });
  }
  if (patch.account !== undefined) c.account = patch.account.trim().slice(0, 40) || DEFAULT_ACCOUNT;
  if (patch.minutes !== undefined) c.minutes = clampMinutes(patch.minutes);
  if (patch.enabled !== undefined) {
    c.enabled = patch.enabled;
    if (c.enabled) fs.mkdirSync(validateDir(c.dir), { recursive: true });
  }
  const saved = await save(c, client);
  await initFolderImportSchedule(client); // interval may have changed
  return saved;
}

let running = false;

/**
 * One pass over the folder. `now` skips the two-scan stability wait (the "scan now" button).
 * Files go to imported/ or failed/ (+ .error.txt); nothing is deleted and nothing outside the folder is read.
 */
export async function scanImportFolder(
  now = false,
  client: SqlClient = requireV3Database(),
): Promise<FolderImportConfig> {
  if (running) return getFolderImportConfig(client);
  running = true;
  try {
    const c = await getFolderImportConfig(client);
    if (isKeyLocked()) return save({ ...c, status: "locked", error: null }, client);
    const dir = validateDir(c.dir);
    fs.mkdirSync(dir, { recursive: true });
    let prev: Seen = {};
    try {
      prev = JSON.parse((await getImportGlobalSetting(client, GLOBAL_WORKSPACE, SEEN)) ?? "{}");
    } catch {
      // Unreadable stored value: start from the default.
    }
    const workspaces = await listImportWorkspaces(client, GLOBAL_WORKSPACE, { includeDemo: true });
    const workspaceId = workspaces[0].id;
    // One subfolder per known account, so a downloaded statement lands on the right account.
    for (const a of await listImportStatementAccounts(client, String(workspaceId)))
      fs.mkdirSync(path.join(dir, folderNameFor(a)), { recursive: true });
    const folders: { folder: string; account: string; prefix: string; ws: number }[] = [];
    // A workspace folder is laid out like the import folder itself: loose files, plus a subfolder per account.
    const addTree = (base: string, ws: number, prefix: string) => {
      folders.push({ folder: base, account: c.account, prefix, ws });
      for (const e of fs.readdirSync(base, { withFileTypes: true })) {
        if (!e.isDirectory() || SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
        const target = prefix ? undefined : workspaceForFolder(e.name, workspaces);
        const label = `${prefix}${e.name}/`;
        if (target === undefined)
          folders.push({
            folder: path.join(base, e.name),
            account: accountForFolder(e.name),
            prefix: label,
            ws,
          });
        else if (target !== null) addTree(path.join(base, e.name), target, label);
        // Left untouched; said once, not on every scan.
        else if (!c.history.some((h) => h.file === label && h.error === "unknownWorkspace"))
          c.history.unshift({
            at: new Date().toISOString(),
            file: label,
            added: 0,
            duplicates: 0,
            error: "unknownWorkspace",
          });
      }
    };
    addTree(dir, workspaceId, "");
    const seen: Seen = {};
    for (const { folder, account, prefix, ws } of folders) {
      const mine = Object.fromEntries(
        Object.entries(prev)
          .filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes("/"))
          .map(([k, v]) => [k.slice(prefix.length), v]),
      );
      const picked = pickStableFiles(folder, mine);
      const files = now ? Object.keys(picked.seen) : picked.ready;
      for (const name of files) {
        const label = prefix + name;
        const at = new Date().toISOString();
        let parsed = false;
        try {
          const { rows, source } = await statementRows(
            new Uint8Array(fs.readFileSync(path.join(folder, name))),
            name,
          );
          if (rows.length === 0) throw new Error("noRows");
          if (rows.length > MAX_IMPORT_ROWS) throw new Error("tooMany");
          parsed = true;
          const r = await saveStatementImport(
            ws,
            account,
            rows,
            false,
            source,
            name,
            "ILS",
            client,
          );
          moveInto(folder, name, "imported");
          c.history.unshift({
            at,
            file: label,
            added: r.added,
            duplicates: r.duplicates,
            error: null,
          });
          if (r.added > 0) {
            c.totalAdded += r.added;
            c.lastAddedAt = at;
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message.slice(0, 200) : "failed";
          // A file the reader cannot map is not a failure to retry: it waits in the pending inbox
          // for the workbench, and stays where it is so the recorded path remains valid.
          if (!parsed) {
            try {
              const pendingPath = path.join(folder, name);
              const stat = fs.statSync(pendingPath);
              await upsertPendingFile(
                {
                  workspaceId: ws,
                  path: pendingPath,
                  fileName: name,
                  fileSha256: crypto
                    .createHash("sha256")
                    .update(fs.readFileSync(pendingPath))
                    .digest("hex"),
                  size: stat.size,
                  mtimeMs: Math.trunc(stat.mtimeMs),
                  detectedFormat: null,
                  reasonCode: msg.slice(0, 40),
                },
                client,
              );
              c.history.unshift({ at, file: label, added: 0, duplicates: 0, error: "pending" });
              delete picked.seen[name];
              continue;
            } catch {
              // Fall through to failed/ when the file cannot be recorded.
            }
          }
          try {
            moveInto(folder, name, "failed", `${at}\n${msg}\n`);
          } catch {
            // File vanished or locked: retried on the next scan.
          }
          c.history.unshift({ at, file: label, added: 0, duplicates: 0, error: msg });
        }
        delete picked.seen[name];
      }
      for (const [k, v] of Object.entries(picked.seen)) seen[prefix + k] = v;
    }
    await setImportGlobalSetting(client, GLOBAL_WORKSPACE, SEEN, JSON.stringify(seen));
    return save(
      {
        ...c,
        history: c.history.slice(0, 20),
        lastScanAt: new Date().toISOString(),
        status: "ok",
        error: null,
      },
      client,
    );
  } catch (e) {
    return save(
      {
        ...(await getFolderImportConfig(client)),
        lastScanAt: new Date().toISOString(),
        status: "error",
        error: e instanceof Error ? e.message.slice(0, 200) : "failed",
      },
      client,
    );
  } finally {
    running = false;
  }
}

declare global {
  var __folderImportTimer: ReturnType<typeof setInterval> | undefined;
}

/** Every `minutes` (1–60, default 5) while enabled; a scan still running makes the next tick a no-op. */
export async function initFolderImportSchedule(
  client: SqlClient = requireV3Database(),
): Promise<void> {
  if (globalThis.__folderImportTimer) clearInterval(globalThis.__folderImportTimer);
  globalThis.__folderImportTimer = undefined;
  let c: FolderImportConfig;
  try {
    c = await getFolderImportConfig(client);
  } catch (e) {
    console.error("[folder-import] init failed:", e instanceof Error ? e.message : e);
    return;
  }
  if (!c.enabled) return;
  const tick = () => {
    void (async () => {
      try {
        if (await backendIsActive(client)) {
          // Durable mode: the scheduler owns the scan; enqueue one low-priority job per workspace.
          const bucket = Math.floor(Date.now() / (c.minutes * 60_000));
          const workspaces = await listImportWorkspaces(client, GLOBAL_WORKSPACE, {
            includeDemo: true,
          });
          for (const workspace of workspaces) {
            if ((await backendModeForWorkspace(workspace.id, client)) === "off") continue;
            await enqueueJob(client, {
              workspaceId: workspace.id,
              type: "folder.scan",
              idempotencyKey: `folder.scan:${workspace.id}:${bucket}`,
              payload: { workspaceId: workspace.id, bucket: String(bucket) },
            });
          }
          return;
        }
        await scanImportFolder(false, client);
      } catch (e) {
        console.error("[folder-import] scan failed:", e);
      }
    })();
  };
  globalThis.__folderImportTimer = setInterval(tick, c.minutes * 60_000);
  globalThis.__folderImportTimer.unref?.();
}
