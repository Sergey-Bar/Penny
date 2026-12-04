import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import {
  backoff,
  checkSecret,
  failed,
  listPasskeys,
  succeeded,
  unlock,
  unlockWithPasskey,
  type CheckResult,
} from "@/server/lib/app-lock";
import { relyingParty, unlockOptions, verifyAssertion } from "@/server/lib/passkeys";
import { getRemoteAccess, isRemoteHost } from "@/server/remote-access/config";
import { withSession } from "../session-cookie";

export const dynamic = "force-dynamic";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/** The Host header without its port; IPv6 literals keep their brackets. */
function hostOf(request: Request): string {
  const raw = (request.headers.get("host") ?? new URL(request.url).host).toLowerCase();
  return raw.startsWith("[") ? raw.slice(0, raw.indexOf("]") + 1) : raw.split(":")[0];
}

/** TLS terminates at the reverse proxy (Cloudflare/Tailscale), which marks the hop as https. */
function forwardedHttps(request: Request): boolean {
  return request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() === "https";
}

/**
 * A plain-HTTP address on the home network exposes the passphrase to anyone on the Wi-Fi. Unlocking
 * over loopback is fine, and so is a configured remote host reached through its TLS edge.
 */
function unlockAddressSafe(request: Request): boolean {
  if (forwardedHttps(request)) return true;
  if (LOOPBACK_HOSTS.has(hostOf(request))) return true;
  return isRemoteHost(request.headers.get("host"), getRemoteAccess().host);
}

/** Loopback failures and remote/LAN failures must not share the lockout counter. */
const scopeOf = (request: Request): "local" | "remote" =>
  LOOPBACK_HOSTS.has(hostOf(request)) ? "local" : "remote";

const refuse = (check: Extract<CheckResult, { ok: false }>) =>
  NextResponse.json(
    { error: check.reason, retryAfter: check.retryAfter },
    { status: check.reason === "wait" ? 429 : 401 },
  );

/** `{secret}` (passphrase or recovery code), `{passkey: "options"}`, or `{passkey: <assertion>, prfOutput}`. */
export const POST = handle("lock/unlock", async (request: Request) => {
  if (!unlockAddressSafe(request))
    return NextResponse.json({ error: "insecure_unlock" }, { status: 403 });
  const scope = scopeOf(request);
  const body = (await request.json().catch(() => ({}))) as {
    secret?: unknown;
    passkey?: "options" | AuthenticationResponseJSON;
    prfOutput?: unknown;
  };
  let token: string;
  if (body.passkey === "options") {
    const options = await unlockOptions(relyingParty(request).rpID);
    return NextResponse.json(options ?? { error: "no_passkeys" }, { status: options ? 200 : 404 });
  } else if (body.passkey) {
    // Same back-off as a wrong passphrase, in this request's bucket.
    const wait = backoff(Date.now(), scope);
    if (wait && !wait.ok) return refuse(wait);
    const assertion = body.passkey;
    const key = listPasskeys().find((k) => k.id === assertion.id);
    const counter = key ? await verifyAssertion(relyingParty(request), assertion, key) : null;
    try {
      if (!key || counter === null) throw new Error("wrong");
      const prf = Buffer.from(String(body.prfOutput ?? ""), "base64url");
      token = unlockWithPasskey(key.id, prf, counter);
      succeeded(scope);
    } catch {
      return refuse(failed(Date.now(), scope) as Extract<CheckResult, { ok: false }>);
    }
  } else {
    const check = await checkSecret(body.secret, Date.now(), scope);
    if (!check.ok) return refuse(check);
    token = await unlock(body.secret as string);
  }
  // The bot could not read its token while the key was wrapped.
  const { startBot } = await import("@/server/bot");
  startBot();
  return withSession(NextResponse.json({ ok: true }), request, token);
});
