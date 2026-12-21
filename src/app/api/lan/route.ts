import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { isLockEnabled } from "@/server/lib/app-lock";
import { lockReauth } from "@/server/lib/lock-reauth";
import { isLanEnabled, lanAddresses, setLanEnabled } from "@/server/lib/lan-access";
import { getRemoteAccess } from "@/server/remote-access/config";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { demoWorkspaceBlockedResponse } from "@/server/demo/guard";

export const dynamic = "force-dynamic";

// Set by scripts/serve.mjs and desktop/main.cjs: the host the server was started on, and whether exit code 75 restarts it.
const listening = () => process.env.PENNY_LISTEN_HOST ?? null;
const restartable = () => process.env.PENNY_RESTARTABLE === "1";
function installMode(): "docker" | "desktop" | "source" | "env" {
  const declared = process.env.PENNY_INSTALL;
  if (declared === "docker" || declared === "desktop") return declared;
  // In Docker the image/compose sets PENNY_INSTALL=docker. Do not guess from /.dockerenv: CI
  // test containers also have it while running the app from source, which changed the visual
  // baseline of Settings > Privacy.
  if (declared) return "env";
  return "source";
}

export const GET = handle("lan", async (request: Request) => {
  const enabled = isLanEnabled();
  const host = listening();
  const port = new URL(request.url).port || process.env.PORT || "";
  const mode = installMode();
  // Docker publishes the host port explicitly (loopback by default) and the container always
  // binds 0.0.0.0, so a LAN toggle cannot widen the host surface and container IPs are unreachable
  // from the phone. The UI explains the supported overrides instead of showing fake URLs.
  const docker = mode === "docker";
  return NextResponse.json({
    enabled,
    lockEnabled: isLockEnabled(),
    installMode: mode,
    // null when the launcher is unknown (dev, manual `next start`): the UI shows instructions instead.
    needsRestart: docker ? false : host === null ? null : enabled !== (host === "0.0.0.0"),
    restartable: docker ? false : restartable(),
    urls: docker ? [] : lanAddresses().map((ip) => `http://${ip}:${port}`),
    platform: process.platform,
  });
});

export const POST = handle("lan", async (request: Request) => {
  const demoBlocked = demoWorkspaceBlockedResponse(getWorkspaceIdFromRequest(request));
  if (demoBlocked) return demoBlocked;
  const body = ((await request.json().catch(() => ({}))) ?? {}) as {
    enabled?: unknown;
    action?: unknown;
    secret?: unknown;
  };
  if (body.action === "restart") {
    if (!restartable()) return NextResponse.json({ error: "not_restartable" }, { status: 400 });
    setTimeout(() => process.exit(75), 300); // the launcher re-reads the flag and starts again
    return NextResponse.json({ ok: true });
  }
  if (typeof body.enabled !== "boolean")
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  if (body.enabled && !isLockEnabled())
    return NextResponse.json({ error: "lock_required" }, { status: 409 });
  if (installMode() === "docker") {
    // The container already listens on 0.0.0.0; access is controlled by the published port.
    return NextResponse.json({ error: "docker_port_mapping" }, { status: 409 });
  }
  // Tailscale Serve injects identity headers; mixing it with plain LAN access would accept them
  // from the home network too. The two modes are mutually exclusive.
  if (body.enabled && getRemoteAccess().mode === "proxy")
    return NextResponse.json({ error: "remote_proxy_conflict" }, { status: 409 });
  // Turning this on widens the network surface, so a borrowed session is not enough: ask for the
  // lock passphrase again, exactly like creating a backup.
  if (body.enabled && !isLanEnabled()) {
    const refused = await lockReauth(body.secret);
    if (refused) return refused;
  }
  setLanEnabled(body.enabled);
  return NextResponse.json({ ok: true });
});
