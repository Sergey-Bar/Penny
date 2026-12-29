import "server-only";

export interface LauncherUpdateState {
  phase: "idle" | "checking" | "downloading" | "ready" | "error";
  version: string | null;
  available: string | null;
  progress: number | null;
  error: string | null;
  restartRequired: boolean;
}

function loopbackControl(value: string | undefined, token: string | undefined): string | null {
  if (!value || !token || token.trim().length < 16) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:") return null;
    if (!["127.0.0.1", "localhost", "[::1]", "::1"].includes(url.hostname)) return null;
    if (url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Reads the native launcher's update state over its loopback control endpoint. Returns null when
 * this install is not managed by the launcher or the endpoint is unreachable; no token is exposed.
 */
export async function launcherUpdateState(
  env: Record<string, string | undefined> = process.env,
): Promise<LauncherUpdateState | null> {
  const origin = loopbackControl(env.PENNY_LAUNCHER_CONTROL, env.PENNY_LAUNCHER_TOKEN);
  if (!origin) return null;
  try {
    const response = await fetch(`${origin}/v1/status`, {
      headers: { authorization: `Bearer ${env.PENNY_LAUNCHER_TOKEN}` },
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return null;
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") return null;
    const phase = ["idle", "checking", "downloading", "ready", "error"].includes(String(body.phase))
      ? (body.phase as LauncherUpdateState["phase"])
      : "idle";
    return {
      phase,
      version: typeof body.version === "string" ? body.version : null,
      available: typeof body.available === "string" ? body.available : null,
      progress:
        typeof body.progress === "number" && Number.isFinite(body.progress)
          ? Math.max(0, Math.min(1, body.progress))
          : null,
      error: typeof body.error === "string" ? body.error.slice(0, 200) : null,
      restartRequired: body.restartRequired === true,
    };
  } catch {
    return null;
  }
}

async function launcherControlPost(
  path: "/v1/check" | "/v1/restart",
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  const origin = loopbackControl(env.PENNY_LAUNCHER_CONTROL, env.PENNY_LAUNCHER_TOKEN);
  if (!origin) return false;
  try {
    const response = await fetch(`${origin}${path}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.PENNY_LAUNCHER_TOKEN}`,
        "content-type": "application/json",
      },
      body: "{}",
      signal: AbortSignal.timeout(2000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** Manual update check from Settings; works even when automatic checks are switched off. */
export async function requestLauncherUpdateCheck(
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  return launcherControlPost("/v1/check", env);
}

/** Ask the launcher to restart the app so a staged update can be applied. */
export async function requestLauncherRestart(
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  return launcherControlPost("/v1/restart", env);
}
