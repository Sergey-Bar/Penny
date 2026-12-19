// Penny desktop: starts the bundled Next.js server with Electron's own Node and shows it in a window.
// No Node install, no terminal. Data lives in the per-user app folder; scrapers use the installed Chrome or Edge.
const { app, BrowserWindow, shell, dialog } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { createEmbeddedPostgres, LOG_ROTATE_BYTES } = require("./embedded-postgres.cjs");
const { downloadUpdate, shouldCheckForUpdates } = require("./update.cjs");
const { isAppUrl, isSafeExternal } = require("./navigation.cjs");

// The data folder is named after the product.
app.setName("Penny");
app.setPath("userData", path.join(app.getPath("appData"), "Penny"));

let server = null;
let win = null;
let embedded = null;
/** A downloaded, checksum-verified installer waiting to run. */
let pendingUpdate = null;

if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

/** The installed Chrome or Edge, so the bank scrapers need no browser download. */
function findBrowser() {
  const candidates =
    process.platform === "win32"
      ? [
          path.join(
            process.env.PROGRAMFILES || "C:\\Program Files",
            "Google\\Chrome\\Application\\chrome.exe",
          ),
          path.join(
            process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)",
            "Google\\Chrome\\Application\\chrome.exe",
          ),
          path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
          path.join(
            process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)",
            "Microsoft\\Edge\\Application\\msedge.exe",
          ),
          path.join(
            process.env.PROGRAMFILES || "C:\\Program Files",
            "Microsoft\\Edge\\Application\\msedge.exe",
          ),
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
          ]
        : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

/** A free port on localhost, so a second app or dev server never clashes. */
function freePort(preferred = 0, host = "127.0.0.1", required = false) {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", (e) => (preferred && !required ? resolve(freePort(0, host)) : reject(e)));
    s.listen(preferred, host, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

/** Shown while the server starts, so the app is never invisible for a minute. */
function loadingPage() {
  const he = app.getLocale().startsWith("he");
  return `data:text/html;charset=utf-8,${encodeURIComponent(
    `<!doctype html><html lang="${he ? "he" : "en"}" dir="${he ? "rtl" : "ltr"}"><head><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#f4f3fb;color:#171326}
.card{text-align:center;padding:32px}h1{font-size:1.25rem;margin:0 0 8px}p{margin:0;color:#4b4566}
.dot{display:inline-block;width:8px;height:8px;margin:0 3px;border-radius:50%;background:#6c5ce7;animation:b 1s infinite alternate}
.dot:nth-child(2){animation-delay:.2s}.dot:nth-child(3){animation-delay:.4s}@keyframes b{to{opacity:.2}}
@media (prefers-color-scheme:dark){body{background:#0b0a1a;color:#f2f0fa}p{color:#b6b0d0}}
</style></head><body><main class="card"><h1>${he ? "Penny מתחילה" : "Penny is starting"}</h1><p>${he ? "עוד רגע, טוענת את הנתונים שלכם." : "One moment, loading your data."}</p><span class="dot"></span><span class="dot"></span><span class="dot"></span></main></body></html>`,
  )}`;
}

async function waitFor(url, ms = 60000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function start() {
  // Packaged: the server ships in resources/server. In development: the standalone build in the repo.
  const serverDir = app.isPackaged
    ? path.join(process.resourcesPath, "server")
    : path.join(__dirname, "..", ".next", "standalone");
  const entry = path.join(serverDir, "server.js");
  if (!fs.existsSync(entry)) {
    dialog.showErrorBox("Penny", `The app files are missing (${entry}). Reinstall Penny.`);
    return app.quit();
  }

  // Official installers carry the usage-count collector URL from the build; forks do not.
  let buildUsageUrl = "";
  try {
    const usage = JSON.parse(fs.readFileSync(path.join(serverDir, "usage-config.json"), "utf8"));
    if (typeof usage?.url === "string") buildUsageUrl = usage.url;
  } catch {
    // No config: the usage count is unavailable, which is the intended local-build behavior.
  }
  const usageUrl = process.env.PENNY_USAGE_STATS_URL || buildUsageUrl;
  const dataDir = path.join(app.getPath("userData"), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  // Phone access (Settings > Privacy) listens on the network, on a fixed port so the phone URL stays the same.
  // Phone access only behind the app lock: a leftover flag without a lock never opens the network.
  const lan =
    fs.existsSync(path.join(dataDir, "lan-access.json")) &&
    fs.existsSync(path.join(dataDir, ".app-lock.json"));
  const host = lan ? "0.0.0.0" : "127.0.0.1";
  let port;
  try {
    // Phone access keeps its fixed port; a silent random one would break the saved phone URL.
    port = await freePort(lan ? 41234 : 0, host, lan);
  } catch {
    dialog.showErrorBox(
      "Penny",
      lan
        ? "Phone access needs port 41234, but another app is using it. Close that app or turn phone access off, then open Penny again."
        : "Penny could not open a local port. Close another copy of Penny and try again.",
    );
    return app.quit();
  }
  const browser = findBrowser();

  // v3 ships its own PostgreSQL 17 cluster. The cluster lives under the app's data folder, listens
  // on loopback and is stopped with the app; Core Server users can point PENNY_DATABASE_URL elsewhere.
  let databaseUrl = process.env.PENNY_DATABASE_URL;
  if (!databaseUrl) {
    const postgres = createEmbeddedPostgres({
      resourcesPath: app.isPackaged ? process.resourcesPath : __dirname,
      dataRoot: dataDir,
      logger: (message) => console.error("[postgres]", message),
    });
    try {
      const started = await postgres.ensureStarted();
      embedded = postgres;
      databaseUrl = started.connectionString;
      // A copy before the server applies any migration. A failed copy is logged, not fatal: the
      // user's data is still in the cluster, and refusing to start would lock them out of it.
      try {
        const dump = postgres.snapshot({ version: app.getVersion() });
        if (dump) console.error("[postgres] backup written", dump);
      } catch (error) {
        console.error("[postgres] backup failed:", error instanceof Error ? error.message : error);
      }
    } catch (error) {
      dialog.showErrorBox(
        "Penny",
        `Penny could not start its local database. ${error instanceof Error ? error.message : error}`,
      );
      return app.quit();
    }
  }
  const migrationsDir = path.join(serverDir, "packages", "db", "migrations-postgres");
  const legacySqlite = path.join(dataDir, "penny.db");
  const legacyEnv = fs.existsSync(legacySqlite) ? { PENNY_LEGACY_SQLITE_PATH: legacySqlite } : {};

  server = spawn(process.execPath, [entry], {
    cwd: serverDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      PORT: String(port),
      HOSTNAME: host,
      PENNY_LISTEN_HOST: host,
      PENNY_RESTARTABLE: "1",
      PENNY_INSTALL: "desktop",
      ...(usageUrl ? { PENNY_USAGE_STATS_URL: usageUrl } : {}),
      PENNY_DATA_DIR: dataDir,
      PENNY_DATABASE_URL: databaseUrl,
      ...(embedded ? { PENNY_PG_BIN_DIR: embedded.binDir() } : {}),
      PENNY_V3: "1",
      PENNY_WORKSPACE_ID: process.env.PENNY_WORKSPACE_ID ?? "1",
      PENNY_V3_BOOTSTRAP: "1",
      ...legacyEnv,
      ...(fs.existsSync(migrationsDir) ? { PENNY_V3_MIGRATIONS_DIR: migrationsDir } : {}),
      ...(browser ? { PUPPETEER_EXECUTABLE_PATH: browser } : {}),
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  const logFile = path.join(app.getPath("userData"), "server.log");
  // One previous generation is kept; the log would otherwise grow for the life of the install.
  try {
    if (fs.statSync(logFile).size > LOG_ROTATE_BYTES) fs.renameSync(logFile, `${logFile}.1`);
  } catch {
    // No log yet.
  }
  const log = fs.createWriteStream(logFile, { flags: "a" });
  server.stdout.pipe(log);
  server.stderr.pipe(log);
  server.on("exit", (code) => {
    if (code === 75) {
      // Restart asked from Settings (phone access changed): relaunch so the server binds again.
      app.isQuitting = true;
      app.relaunch();
      return app.exit(0);
    }
    if (app.isQuitting) return;
    // Without its server the window is dead: offer a restart instead of leaving it open.
    const choice = dialog.showMessageBoxSync({
      type: "error",
      title: "Penny",
      message: `Penny stopped unexpectedly (code ${code}).`,
      detail: `Details: ${logFile}`,
      buttons: ["Restart", "Quit"],
      defaultId: 0,
    });
    app.isQuitting = true;
    if (choice === 0) app.relaunch();
    app.exit(0);
  });

  const url = `http://127.0.0.1:${port}`;
  appUrl = url;
  win = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 380,
    show: false,
    title: "Penny",
    backgroundColor: "#f5f5fa",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  // Links to other sites open in the user's browser, never inside the app.
  // The rules live in navigation.cjs.
  const appOrigin = new URL(url).origin;
  const isApp = (target) => isAppUrl(target, appOrigin);
  const openOutside = (target) => {
    if (isSafeExternal(target)) shell.openExternal(new URL(target).href);
  };
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (!isApp(target)) openOutside(target);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, target) => {
    if (!isApp(target)) {
      e.preventDefault();
      openOutside(target);
    }
  });
  // Paint the loading card immediately instead of waiting up to a minute for the server.
  await win.loadURL(loadingPage());
  win.show();

  if (!(await waitFor(`${url}/api/health`, 600000))) {
    dialog.showErrorBox("Penny", "Penny did not start in time. Try opening it again.");
    return app.quit();
  }
  await showMigrationNotice(dataDir);
  await warnOnVersionMismatch(url);
  await win.loadURL(url);
}

/** Shows the one-time result of a successful legacy import. */
async function showMigrationNotice(dataDir) {
  try {
    const file = path.join(dataDir, "migration", "status.json");
    const stat = fs.statSync(file);
    if (Date.now() - stat.mtimeMs > 10 * 60 * 1000) return;
    const status = JSON.parse(fs.readFileSync(file, "utf8"));
    if (status.status !== "migrated") return;
    await dialog.showMessageBox({
      type: "info",
      title: "Penny 3.0",
      message: "הנתונים מגרסה 2.x הועברו ל-PostgreSQL.",
      detail:
        `${status.migration?.tables ?? 0} טבלאות, ${status.migration?.inserted ?? 0} רשומות. גיבוי נשמר בתיקיית הגיבויים.` +
        (status.migration?.warnings ? `\n\nהערות בדיקה: ${status.migration.warnings}` : ""),
      buttons: ["המשך"],
    });
  } catch {
    // A fresh install has no status file.
  }
}

/** The shell and the bundled server must report the same build; a mismatch explains a wrong update banner. */
async function warnOnVersionMismatch(url) {
  try {
    const health = await fetch(`${url}/api/health`).then((r) => (r.ok ? r.json() : null));
    const serverVersion = typeof health?.version === "string" ? health.version : null;
    if (serverVersion && serverVersion !== app.getVersion()) {
      console.warn(
        `[desktop] version mismatch: shell ${app.getVersion()}, server ${serverVersion}`,
      );
    }
  } catch (err) {
    console.warn("[desktop] could not read the server version", err && err.message);
  }
}

const he = () => app.getLocale().startsWith("he");

/** Runs the installer silently after this process exits; with `relaunch` it opens Penny again when done. */
function runInstaller(relaunch) {
  if (!pendingUpdate) return;
  spawn(pendingUpdate.file, ["/S", ...(relaunch ? ["--force-run"] : [])], {
    detached: true,
    stdio: "ignore",
  }).unref();
  pendingUpdate = null;
}

/** Windows only: fetch a newer release in the background, then ask to restart (or install on quit). Off with PENNY_UPDATE_CHECK=0. */
let appUrl = null;
async function checkForUpdate() {
  const gate = {
    platform: process.platform,
    packaged: app.isPackaged,
    pending: Boolean(pendingUpdate),
    envDisabled: process.env.PENNY_UPDATE_CHECK === "0",
  };
  // Only the platform/packaging/environment part is known before the setting is read.
  if (!shouldCheckForUpdates({ ...gate, setting: { enabled: true } })) return;
  try {
    // The Settings > Privacy switch lives in the app's database. A locked app (401) cannot read it,
    // so a null answer must be treated as "off" instead of quietly downloading an update.
    const setting =
      appUrl &&
      (await fetch(`${appUrl}/api/update`).then(
        (r) => (r.ok ? r.json() : null),
        () => null,
      ));
    if (!shouldCheckForUpdates({ ...gate, setting })) return;
    const found = await downloadUpdate({
      repo: process.env.PENNY_UPDATE_REPO || "Sergey-Bar/Penny",
      current: app.getVersion(),
      dir: path.join(app.getPath("temp"), "penny-update"),
      log: (m) => console.error(m),
    });
    if (!found || !win) return;
    pendingUpdate = found;
    const { response } = await dialog.showMessageBox(win, {
      type: "info",
      buttons: he() ? ["הפעלה מחדש עכשיו", "אחר כך"] : ["Restart now", "Later"],
      defaultId: 0,
      cancelId: 1,
      message: he() ? `גרסה ${found.version} מוכנה` : `Penny ${found.version} is ready`,
      detail: he()
        ? "ההתקנה לוקחת כמה שניות והנתונים שלכם נשארים כמו שהם. אם תבחרו אחר כך, היא תותקן כשתסגרו את האפליקציה."
        : "It installs in a few seconds and your data stays as it is. Choose Later to install it when you close Penny.",
    });
    if (response === 0) {
      runInstaller(true);
      app.quit();
    }
  } catch (err) {
    console.error("[update]", err && err.message);
  }
}

app.whenReady().then(async () => {
  await start();
  setTimeout(() => void checkForUpdate(), 30_000).unref?.();
  setInterval(() => void checkForUpdate(), 6 * 60 * 60 * 1000).unref?.();
});
app.on("before-quit", () => {
  app.isQuitting = true;
  if (server && !server.killed) server.kill();
  if (embedded) {
    try {
      embedded.stop();
    } catch (error) {
      console.error("[postgres] stop", error instanceof Error ? error.message : error);
    }
    embedded = null;
  }
  runInstaller(false);
});
app.on("window-all-closed", () => app.quit());
