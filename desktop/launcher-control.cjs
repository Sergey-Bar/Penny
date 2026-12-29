// Client for the launcher's loopback control endpoint. The launcher owns update checks, downloads,
// atomic swaps and rollbacks; Electron only reports "interactive + unlocked + setting enabled" and
// displays the launcher's state. The endpoint is bound to 127.0.0.1 and authenticated with a random
// token passed in PENNY_LAUNCHER_CONTROL / PENNY_LAUNCHER_TOKEN for this launch only.
const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

function parseControlUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:") return null;
  if (!LOOPBACK.has(url.hostname)) return null;
  if (url.username || url.password) return null;
  return url.origin;
}

/** Returns `{ url, token }` only for a loopback control URL and a non-empty random token. */
function launcherControlConfig(env = process.env) {
  const url = parseControlUrl(env.PENNY_LAUNCHER_CONTROL);
  const token = typeof env.PENNY_LAUNCHER_TOKEN === "string" ? env.PENNY_LAUNCHER_TOKEN.trim() : "";
  if (!url || token.length < 16) return null;
  return { url, token };
}

function controlEnabled(config) {
  return Boolean(config && config.url && config.token);
}

async function launcherRequest(config, path, options = {}) {
  if (!controlEnabled(config)) return null;
  if (typeof path !== "string" || !path.startsWith("/v1/")) return null;
  const timeout = options.timeoutMs ?? 10_000;
  try {
    const response = await fetch(`${config.url}${path}`, {
      method: options.method ?? "GET",
      headers: {
        authorization: `Bearer ${config.token}`,
        ...(options.body ? { "content-type": "application/json" } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) return null;
    return await response.json().catch(() => null);
  } catch {
    return null;
  }
}

/** Shares whether updates may be checked now and the shell's startup phase with the launcher. */
async function reportLauncherState(config, state) {
  return launcherRequest(config, "/v1/state", {
    method: "POST",
    body: {
      appUrl: typeof state?.appUrl === "string" ? state.appUrl : null,
      locale: typeof state?.locale === "string" ? state.locale : null,
      interactive: state?.interactive === true,
      unlocked: state?.unlocked === true,
      updateEnabled: state?.updateEnabled === true,
      version: typeof state?.version === "string" ? state.version : null,
      migrationStarted: state?.migrationStarted === true,
      ready: state?.ready === true,
    },
  });
}

/** Authenticated, idempotent startup lifecycle signal for the current launch only. */
async function reportLauncherLifecycle(config, event) {
  const runId = typeof event?.runId === "string" ? event.runId.trim() : "";
  const phases = ["launching", "migrationStarted", "ready", "failed", "stopped"];
  if (!runId || !phases.includes(event?.phase)) return null;
  return launcherRequest(config, "/v1/lifecycle", {
    method: "POST",
    body: {
      runId,
      phase: event.phase,
      version: typeof event?.version === "string" ? event.version : null,
    },
  });
}

/** Reads the launcher's update state for the Settings card. */
async function readLauncherUpdateState(config) {
  const result = await launcherRequest(config, "/v1/status");
  if (!result || typeof result !== "object") return null;
  return {
    phase: typeof result.phase === "string" ? result.phase : "idle",
    version: typeof result.version === "string" ? result.version : null,
    available: typeof result.available === "string" ? result.available : null,
    progress: typeof result.progress === "number" ? result.progress : null,
    error: typeof result.error === "string" ? result.error : null,
    restartRequired: result.restartRequired === true,
  };
}

async function requestLauncherUpdateCheck(config) {
  return launcherRequest(config, "/v1/check", { method: "POST", body: {} });
}

async function requestLauncherRestart(config) {
  return launcherRequest(config, "/v1/restart", { method: "POST", body: {} });
}

/**
 * Pure update policy. With a launcher, updates are allowed on Windows and Linux x64 for a packaged
 * install, only while the setting is known enabled and the launcher is interactive/unlocked.
 * The launcher itself still refuses to touch GitHub when the app is closed or locked.
 */
function shouldRequestLauncherUpdate({ platform, packaged, envDisabled, setting, state }) {
  if (!["win32", "linux"].includes(platform)) return false;
  if (!packaged || envDisabled) return false;
  if (setting == null || setting.enabled === false) return false;
  if (!state || state.interactive !== true || state.unlocked !== true) return false;
  if (state.updateEnabled === false) return false;
  return true;
}

module.exports = {
  parseControlUrl,
  launcherControlConfig,
  controlEnabled,
  launcherRequest,
  reportLauncherState,
  reportLauncherLifecycle,
  readLauncherUpdateState,
  requestLauncherUpdateCheck,
  requestLauncherRestart,
  shouldRequestLauncherUpdate,
};
