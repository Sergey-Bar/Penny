// Penny desktop: starts the bundled Next.js server with Electron's own Node and shows it in a window.
// No Node install, no terminal. Data lives in the per-user app folder; scrapers use the installed Chrome or Edge.
const { app, BrowserWindow, shell, dialog } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { createEmbeddedPostgres, LOG_ROTATE_BYTES } = require("./embedded-postgres.cjs");
const {
  launcherControlConfig,
  reportLauncherState,
  reportLauncherLifecycle,
  readLauncherUpdateState,
  requestLauncherUpdateCheck,
  requestLauncherRestart,
  shouldRequestLauncherUpdate,
} = require("./launcher-control.cjs");
const { isAppUrl, isSafeExternal } = require("./navigation.cjs");
const { buildDesktopEnv } = require("./runtime-env.cjs");
const { normalizeLocale, resolveLocale, translate, dirFor } = require("./i18n.cjs");
const { chooseStablePort, writeSavedPort } = require("./port-store.cjs");

// The data folder is named after the product. The launcher passes explicit component paths through
// PENNY_APP_ROOT / PENNY_SERVER_DIR / PENNY_POSTGRES_DIR / PENNY_DATA_DIR / PENNY_LAUNCHER_CONTROL;
// an old full installer without them keeps the packaged Electron layout.
app.setName("Penny");
app.setPath("userData", path.join(app.getPath("appData"), "Penny"));
const shellVersion = () => process.env.PENNY_DESKTOP_VERSION || app.getVersion();
const launcherControl = launcherControlConfig(process.env);
if (process.env.PENNY_DESKTOP_VERSION) {
  try {
    app.setVersion(process.env.PENNY_DESKTOP_VERSION);
  } catch {
    // Cosmetic only: shellVersion() still reports the component version.
  }
}

let server = null;
let win = null;
let embedded = null;
/** Cached UI locale; refreshed after the app loads from <html lang> and persisted in userData. */
let locale = "en";
let serverLogFile = null;
let waitCancel = false;
let actionWaiter = null;
/** Launcher lifecycle signals; readiness and rollback never depend on the lock screen. */
const launcherLifecycle = { migrationStarted: false, ready: false };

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

function localeFile() {
  return path.join(app.getPath("userData"), "locale.json");
}

function savedLocale() {
  try {
    return JSON.parse(fs.readFileSync(localeFile(), "utf8"))?.locale ?? null;
  } catch {
    return null;
  }
}

function rememberLocale(next) {
  const normalized = normalizeLocale(next);
  if (!normalized) return;
  locale = normalized;
  try {
    fs.mkdirSync(path.dirname(localeFile()), { recursive: true });
    fs.writeFileSync(localeFile(), `${JSON.stringify({ locale }, null, 2)}\n`);
  } catch {
    // The next launch falls back to the OS locale.
  }
}

function dirFile() {
  return path.join(app.getPath("userData"), "port.json");
}

/**
 * Picks a stable localhost origin across restarts: the saved port if it is free, otherwise the
 * nearest free port starting at the default 41234. Persisting it keeps cookies, localStorage and
 * the installed PWA on the same origin. Phone access requires a stable port.
 */
async function stablePort(host, lan) {
  const result = await chooseStablePort({
    host,
    lan,
    portFile: dirFile(),
    freePort,
  });
  return { port: result.port, preferred: !result.changed };
}

function loadingPage() {
  const m = (key) => translate(locale, key);
  let icon = "";
  try {
    icon = fs.readFileSync(path.join(__dirname, "icon.png")).toString("base64");
  } catch {
    // Fall back to the letter badge if the packaged icon is missing.
  }
  const badge = icon
    ? `<img class="icon" src="data:image/png;base64,${icon}" alt="">`
    : `<div class="icon fallback">P</div>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(
    `<!doctype html><html lang="${locale}" dir="${dirFor(locale)}"><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><style>
:root{color-scheme:light dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI Variable","Segoe UI",sans-serif;background:radial-gradient(120% 90% at 50% -10%,#efeaff 0%,#f7f6fc 45%,#eef3fb 100%);color:#171326}
body:before{content:"";position:fixed;inset:-20%;background:radial-gradient(45% 45% at 20% 30%,rgba(108,92,231,.16),transparent 70%),radial-gradient(40% 40% at 80% 65%,rgba(79,172,254,.14),transparent 70%);filter:blur(20px);animation:drift 14s ease-in-out infinite alternate}
@keyframes drift{to{transform:translate3d(2%,-2%,0) scale(1.05)}}
.stage{position:relative;width:min(420px,86vw);text-align:center;animation:in .45s cubic-bezier(.2,.8,.2,1) both}
@keyframes in{from{opacity:0;transform:translateY(12px) scale(.98)}}
.icon{width:96px;height:96px;border-radius:26px;box-shadow:0 18px 45px rgba(52,38,120,.22),0 2px 6px rgba(0,0,0,.08);display:block;margin:0 auto 22px;object-fit:cover;animation:float 3.2s ease-in-out infinite}
@keyframes float{50%{transform:translateY(-5px)}}
.icon.fallback{display:grid;place-items:center;background:linear-gradient(145deg,#7c6cf0,#4f8cff);color:#fff;font-size:44px;font-weight:700}
h1{font-size:1.55rem;line-height:1.2;letter-spacing:-.02em;font-weight:650;margin:0 0 8px}
#body{margin:0;color:#5b5677;font-size:.98rem;line-height:1.45}
.track{height:6px;border-radius:999px;background:rgba(108,92,231,.14);overflow:hidden;margin:26px auto 0;width:220px;opacity:0;transition:opacity .3s}
.running .track{opacity:1}
#bar{height:100%;width:8%;border-radius:999px;background:linear-gradient(90deg,#6c5ce7,#4f8cff);transition:width .5s cubic-bezier(.2,.8,.2,1);animation:pulse 1.4s ease-in-out infinite}
@keyframes pulse{50%{filter:brightness(1.12)}}
#status{margin:16px 0 0;font-size:.92rem;font-weight:600;color:#3b355a;min-height:1.2em}
#detail{font-size:.78rem;color:#77718f;margin:6px 0 0;min-height:1em;word-break:break-word;font-variant-numeric:tabular-nums}
.actions{display:none;gap:8px;justify-content:center;margin-top:22px;flex-wrap:wrap}
.failed .actions{display:flex}
.failed .track{opacity:0}
button{font:inherit;border:1px solid rgba(108,92,231,.22);background:rgba(255,255,255,.78);backdrop-filter:blur(10px);border-radius:999px;padding:10px 18px;cursor:pointer;color:#171326;transition:transform .15s ease,background .15s ease}
button:hover{transform:translateY(-1px);background:#fff}
button.primary{background:#6c5ce7;border-color:#6c5ce7;color:#fff}
@media (prefers-color-scheme:dark){body{background:radial-gradient(120% 90% at 50% -10%,#241d4d 0%,#0c0b1b 55%,#0a1220 100%);color:#f4f2fb}#body{color:#b9b3d4}#status{color:#ebe8fa}#detail{color:#9d97bb}.track{background:rgba(255,255,255,.1)}button{background:rgba(30,28,52,.8);border-color:rgba(255,255,255,.14);color:#f4f2fb}button:hover{background:#252243}button.primary{background:#7c6cf0;border-color:#7c6cf0;color:#fff}}
</style></head><body class="running"><main class="stage">${badge}<h1 id="title">${m("loadingTitle")}</h1><p id="body">${m("loadingBody")}</p><div class="track"><div id="bar"></div></div><p id="status" aria-live="polite"></p><p id="detail" class="detail"></p>
<div class="actions"><button class="primary" onclick="location.href='penny-action:retry'">${m("retry")}</button><button onclick="location.href='penny-action:logs'">${m("openLogs")}</button><button onclick="location.href='penny-action:quit'">${m("quit")}</button></div></main></body></html>`,
  )}`;
}

const SCRIPT_STRING_ESCAPES = {
  "<": "\\u003C",
  ">": "\\u003E",
  "/": "\\u002F",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};
function scriptString(value) {
  return JSON.stringify(String(value)).replace(
    /[<>/\u2028\u2029]/g,
    (char) => SCRIPT_STRING_ESCAPES[char],
  );
}

const LOADING_PROGRESS = {
  stageStartingDb: 15,
  stageStartingServer: 42,
  stageWaitingReady: 74,
  stageLoadingApp: 94,
};

async function updateLoading(key, detail = "") {
  if (!win || win.isDestroyed()) return;
  const status = key ? translate(locale, key) : "";
  const width = LOADING_PROGRESS[key];
  const bar = width ? scriptString(`${width}%`) : "null";
  try {
    await win.webContents.executeJavaScript(
      `(()=>{document.body.classList.remove('failed');document.body.classList.add('running');const s=document.getElementById('status');if(s)s.textContent=${scriptString(status)};const d=document.getElementById('detail');if(d)d.textContent=${scriptString(detail)};const w=${bar};const b=document.getElementById('bar');if(b&&w)b.style.width=w;})()`,
    );
  } catch {
    // The page may be navigating to the app.
  }
}

async function showFailurePage(title, body, detail) {
  if (!win || win.isDestroyed()) return;
  try {
    await win.webContents.executeJavaScript(
      `(()=>{document.body.classList.remove('running');document.body.classList.add('failed');const set=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=v};set('title',${scriptString(title)});set('body',${scriptString(body)});set('status','');set('detail',${scriptString(detail || "")});})()`,
    );
  } catch {
    // The error dialog below is still available if the page cannot be updated.
  }
}

function handleAction(action) {
  if (action === "logs") {
    if (serverLogFile && fs.existsSync(serverLogFile)) shell.showItemInFolder(serverLogFile);
    else if (serverLogFile) dialog.showMessageBox({ type: "info", message: serverLogFile });
    return;
  }
  if (action === "quit") {
    app.isQuitting = true;
    app.quit();
    return;
  }
  if (action === "retry") {
    waitCancel = true;
    if (actionWaiter) {
      const resolve = actionWaiter;
      actionWaiter = null;
      resolve("retry");
    }
  }
}

async function waitFor(url, ms = 60000, options = {}) {
  const end = Date.now() + ms;
  let lastCode = null;
  while (Date.now() < end) {
    if (options.cancelled?.()) return { ok: false, cancelled: true };
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (r.ok) return { ok: true };
      const body = r.status === 503 ? await r.json().catch(() => null) : null;
      const code = typeof body?.code === "string" ? body.code : "";
      if (code && code !== lastCode) {
        lastCode = code;
        await options.onStage?.("stageWaitingReady", code);
      }
    } catch {
      // Connection refused while the server boots.
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return { ok: false, timeout: true };
}

async function start() {
  locale = resolveLocale(app.getLocale(), savedLocale());
  rememberLocale(locale);
  // The launcher passes the verified component paths; legacy packaged installs keep the old layout.
  const serverDir =
    process.env.PENNY_SERVER_DIR ||
    (app.isPackaged
      ? path.join(process.resourcesPath, "server")
      : path.join(__dirname, "..", ".next", "standalone"));
  const entry = path.join(serverDir, "server.js");
  if (!fs.existsSync(entry)) {
    dialog.showErrorBox("Penny", translate(locale, "missingFiles", { entry }));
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
  const dataDir = process.env.PENNY_DATA_DIR || path.join(app.getPath("userData"), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  // Phone access (Settings > Privacy) listens on the network, on a fixed port so the phone URL stays the same.
  // Phone access only behind the app lock: a leftover flag without a lock never opens the network.
  const lan =
    fs.existsSync(path.join(dataDir, "lan-access.json")) &&
    fs.existsSync(path.join(dataDir, ".app-lock.json"));
  const host = lan ? "0.0.0.0" : "127.0.0.1";
  let port;
  try {
    const chosen = await stablePort(host, lan);
    port = chosen.port;
    writeSavedPort(dirFile(), port);
  } catch {
    // Backwards-compatible fixed-port guard for phone access.
    try {
      port = await freePort(lan ? 41234 : 0, host, lan);
      writeSavedPort(dirFile(), port);
    } catch {
      dialog.showErrorBox(
        "Penny",
        lan
          ? "Phone access needs port 41234, but another app is using it. Close that app or turn phone access off, then open Penny again."
          : "Penny could not open a local port. Close another copy of Penny and try again.",
      );
      return app.quit();
    }
  }
  const browser = findBrowser();
  const url = `http://127.0.0.1:${port}`;
  appUrl = url;
  const iconPath = path.join(__dirname, "icon.png");
  win = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 380,
    show: false,
    title: "Penny",
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: "#f5f5fa",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  if (process.platform === "darwin" && app.dock && fs.existsSync(iconPath)) {
    try {
      app.dock.setIcon(iconPath);
    } catch {
      // Dock icon is cosmetic.
    }
  }
  // Links to other sites open in the user's browser, never inside the app.
  // The rules live in navigation.cjs. The loading page's buttons navigate to penny-action:.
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
    if (target.startsWith("penny-action:")) {
      e.preventDefault();
      handleAction(target.slice("penny-action:".length));
      return;
    }
    if (!isApp(target)) {
      e.preventDefault();
      openOutside(target);
    }
  });
  // Paint the loading card immediately instead of waiting up to a minute for the server.
  await win.loadURL(loadingPage());
  win.show();

  await updateLoading("stageStartingDb");

  // v3 ships its own PostgreSQL 17 cluster. The cluster lives under the app's data folder, listens
  // on loopback and is stopped with the app; Core Server users can point PENNY_DATABASE_URL elsewhere.
  let databaseUrl = process.env.PENNY_DATABASE_URL;
  if (!databaseUrl) {
    const postgres = createEmbeddedPostgres({
      resourcesPath: app.isPackaged ? process.resourcesPath : __dirname,
      ...(process.env.PENNY_POSTGRES_DIR ? { binDir: process.env.PENNY_POSTGRES_DIR } : {}),
      dataRoot: dataDir,
      logger: (message) => console.error("[postgres]", message),
    });
    try {
      const started = await postgres.ensureStarted();
      embedded = postgres;
      databaseUrl = started.connectionString;
      // A copy before the server applies any migration. Normal starts log a failed snapshot; an
      // upgrade that may run a new database migration sets PENNY_REQUIRE_PRE_MIGRATION_BACKUP=1
      // and fails closed instead of migrating without a verified backup.
      const requireBackup = process.env.PENNY_REQUIRE_PRE_MIGRATION_BACKUP === "1";
      try {
        const dump = postgres.snapshot({ version: shellVersion(), force: requireBackup });
        if (dump) {
          if (!postgres.verifyBackup(dump)) throw new Error(`backup is not verifiable: ${dump}`);
          console.error("[postgres] backup written", dump);
        } else if (requireBackup) {
          throw new Error("required pre-migration backup was skipped");
        }
      } catch (error) {
        if (requireBackup) {
          const message = `${translate(locale, "backupFailed")} ${error instanceof Error ? error.message : error}`;
          await showFailurePage(translate(locale, "errorTitle"), message);
          dialog.showErrorBox("Penny", message);
          try {
            postgres.stop();
          } catch {
            // The cluster may not have started; the launcher keeps the previous version.
          }
          app.exit(78);
          return;
        }
        console.error("[postgres] backup failed:", error instanceof Error ? error.message : error);
      }
    } catch (error) {
      const message = `${translate(locale, "dbStartFailed")} ${error instanceof Error ? error.message : error}`;
      await showFailurePage(translate(locale, "errorTitle"), message);
      dialog.showErrorBox("Penny", message);
      return app.quit();
    }
  }
  const migrationsDir = path.join(serverDir, "packages", "db", "migrations-postgres");
  const legacySqlite = path.join(dataDir, "penny.db");
  const legacyEnv = fs.existsSync(legacySqlite) ? { PENNY_LEGACY_SQLITE_PATH: legacySqlite } : {};

  await updateLoading("stageStartingServer");
  launcherLifecycle.migrationStarted = true;
  if (launcherControl) void reportShellState();
  server = spawn(process.execPath, [entry], {
    cwd: serverDir,
    env: buildDesktopEnv(process.env, {
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      PORT: String(port),
      HOSTNAME: host,
      PENNY_LISTEN_HOST: host,
      PENNY_RESTARTABLE: "1",
      PENNY_INSTALL: "desktop",
      PENNY_PROFILE: "desktop",
      ...(usageUrl ? { PENNY_USAGE_STATS_URL: usageUrl } : {}),
      PENNY_DATA_DIR: dataDir,
      PENNY_DATABASE_URL: databaseUrl,
      ...(embedded ? { PENNY_PG_BIN_DIR: embedded.binDir() } : {}),
      PENNY_WORKSPACE_ID: process.env.PENNY_WORKSPACE_ID ?? "1",
      PENNY_V3_BOOTSTRAP: "1",
      ...legacyEnv,
      ...(fs.existsSync(migrationsDir) ? { PENNY_V3_MIGRATIONS_DIR: migrationsDir } : {}),
      ...(browser ? { PUPPETEER_EXECUTABLE_PATH: browser } : {}),
    }),
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  const logFile = path.join(app.getPath("userData"), "server.log");
  serverLogFile = logFile;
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
      message: translate(locale, "serverStopped", { code }),
      detail: translate(locale, "detailsLog", { log: logFile }),
      buttons: [translate(locale, "restart"), translate(locale, "quitApp")],
      defaultId: 0,
    });
    app.isQuitting = true;
    if (choice === 0) app.relaunch();
    app.exit(0);
  });

  // Staged readiness probe (database, migrations, schema version, role) with retry/quit actions.
  await updateLoading("stageWaitingReady");
  let ready = false;
  while (!ready) {
    waitCancel = false;
    const result = await waitFor(`${url}/api/health/ready`, 600000, {
      cancelled: () => waitCancel,
      onStage: (key, code) =>
        updateLoading(key, code ? `${translate(locale, "waitingFor")} ${code}` : ""),
    });
    if (result.ok) {
      ready = true;
      break;
    }
    if (result.cancelled) {
      await updateLoading("stageRetrying");
      continue;
    }
    const detail = serverLogFile ? translate(locale, "detailsLog", { log: serverLogFile }) : "";
    await showFailurePage(
      translate(locale, "timeoutTitle"),
      translate(locale, "timeoutBody"),
      detail,
    );
    const choice = await new Promise((resolve) => {
      actionWaiter = resolve;
    });
    if (choice !== "retry") {
      app.isQuitting = true;
      return app.quit();
    }
    await updateLoading("stageRetrying");
  }

  await updateLoading("stageLoadingApp");
  await showMigrationNotice(dataDir);
  await warnOnVersionMismatch(url);
  await win.loadURL(url);
  launcherLifecycle.ready = true;
  if (launcherControl) {
    const report = () => void reportShellState();
    win.on("focus", report);
    win.on("blur", report);
    win.on("show", report);
    win.on("hide", report);
    report();
    setInterval(report, 30_000).unref?.();
  }
  // Keep the shell locale in step with the language chosen inside the app.
  win.webContents
    .executeJavaScript("document.documentElement.lang")
    .then((lang) => {
      if (normalizeLocale(lang)) {
        rememberLocale(lang);
        if (launcherControl) void reportShellState();
      }
    })
    .catch(() => {});
}

/** Shows the one-time result of a successful legacy import. */
async function showMigrationNotice(dataDir) {
  try {
    const file = path.join(dataDir, "migration", "status.json");
    const stat = fs.statSync(file);
    if (Date.now() - stat.mtimeMs > 10 * 60 * 1000) return;
    const status = JSON.parse(fs.readFileSync(file, "utf8"));
    if (status.status !== "migrated") return;
    const detail =
      translate(locale, "migrationDetail", {
        tables: status.migration?.tables ?? 0,
        rows: status.migration?.inserted ?? 0,
      }) +
      (status.migration?.warnings
        ? `\n\n${translate(locale, "migrationWarnings", { warnings: status.migration.warnings })}`
        : "");
    await dialog.showMessageBox({
      type: "info",
      title: translate(locale, "migrationTitle"),
      message: translate(locale, "migrationMessage"),
      detail,
      buttons: [translate(locale, "continue")],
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
    const shell = shellVersion();
    if (serverVersion && serverVersion !== shell) {
      console.warn(`[desktop] version mismatch: shell ${shell}, server ${serverVersion}`);
      void dialog.showMessageBox(win, {
        type: "warning",
        title: "Penny",
        message: translate(locale, "versionMismatchTitle"),
        detail: translate(locale, "versionMismatchBody", {
          shell,
          server: serverVersion,
        }),
        buttons: ["OK"],
      });
    }
  } catch (err) {
    console.warn("[desktop] could not read the server version", err && err.message);
  }
}

let appUrl = null;

/** Shares the app's interactive/unlocked/update-setting state with the launcher. */
async function reportShellState() {
  if (!launcherControl) return;
  // Before the window exists the shell is still launching: report migrationStarted/ready but never
  // claim interactive focus or an unlocked UI.
  const hasWindow = Boolean(win) && !win.isDestroyed();
  const visible = hasWindow && win.isVisible() && !win.isMinimized();
  const focused = hasWindow && win.isFocused();
  let unlocked = false;
  let updateEnabled = false;
  if (appUrl) {
    try {
      const response = await fetch(`${appUrl}/api/update`, {
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) {
        const body = await response.json().catch(() => null);
        unlocked = true;
        updateEnabled = body?.enabled !== false;
      } else if (response.status === 401) {
        unlocked = false;
      }
    } catch {
      // The server may still be starting; the launcher treats this as not interactive.
    }
  }
  await reportLauncherState(launcherControl, {
    appUrl,
    locale,
    // interactive/unlocked/updateEnabled gate automatic update checks only; they are never a
    // readiness or rollback signal.
    interactive: visible && focused,
    unlocked,
    updateEnabled,
    version: shellVersion(),
    migrationStarted: launcherLifecycle.migrationStarted,
    ready: launcherLifecycle.ready,
  });
  const runId = process.env.PENNY_LAUNCHER_RUN_ID;
  if (runId) {
    await reportLauncherLifecycle(launcherControl, {
      runId,
      phase: launcherLifecycle.ready
        ? "ready"
        : launcherLifecycle.migrationStarted
          ? "migrationStarted"
          : "launching",
      version: shellVersion(),
    });
  }
}

/**
 * The launcher owns update checks and downloads. Electron only reports the gate state and shows the
 * launcher's result; it never downloads or runs an installer itself.
 */
async function pollLauncherUpdate() {
  if (!launcherControl) return;
  try {
    const state = await readLauncherUpdateState(launcherControl);
    if (!state || !win || win.isDestroyed()) return;
    if (state.restartRequired && state.version) {
      const { response: choice } = await dialog.showMessageBox(win, {
        type: "info",
        buttons: [translate(locale, "updateNow"), translate(locale, "updateLater")],
        defaultId: 0,
        cancelId: 1,
        message: translate(locale, "updateReadyTitle", { version: state.version }),
        detail: translate(locale, "updateReadyDetail"),
      });
      if (choice === 0) {
        app.isQuitting = true;
        await requestLauncherRestart(launcherControl);
        app.quit();
      }
    }
  } catch (err) {
    console.error("[update]", err && err.message);
  }
}

async function checkForUpdate() {
  if (!launcherControl) return;
  try {
    let response = null;
    try {
      if (appUrl) response = await fetch(`${appUrl}/api/update`);
    } catch {
      response = null;
    }
    if (response && response.status === 401) return;
    const setting = response && response.ok ? await response.json() : null;
    const state = await readLauncherUpdateState(launcherControl);
    if (
      !shouldRequestLauncherUpdate({
        platform: process.platform,
        packaged: app.isPackaged || Boolean(process.env.PENNY_SERVER_DIR),
        envDisabled: process.env.PENNY_UPDATE_CHECK === "0",
        setting,
        state,
      })
    )
      return;
    await requestLauncherUpdateCheck(launcherControl);
    await pollLauncherUpdate();
  } catch (err) {
    console.error("[update]", err && err.message);
  }
}

app.whenReady().then(async () => {
  await start();
  if (launcherControl) {
    setTimeout(() => void checkForUpdate(), 30_000).unref?.();
    setInterval(() => void checkForUpdate(), 6 * 60 * 60 * 1000).unref?.();
    setInterval(() => void pollLauncherUpdate(), 30_000).unref?.();
  }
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
});
app.on("window-all-closed", () => app.quit());
