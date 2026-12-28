import type { NextRequest, NextResponse } from "next/server";
import { NextResponse as ResponseClass } from "next/server";
import {
  USER_COOKIE,
  accessEnabledInPostgres,
  currentPlatformUser,
  defaultPlatformWorkspace,
  platformMembershipRole,
  type PlatformUser,
} from "@penny/db";
import { allowedMemberRoute } from "@/server/lib/member-route-policy";
import { setAuthHeaders } from "@/server/lib/auth-headers";
import { v3Database } from "@/server/v3/db";
import { resolveProfileName } from "@/lib/runtime-profile";

/** PostgreSQL is the only runtime whenever a database URL is configured. */
export function isV3PostgresAuthMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.PENNY_DATABASE_URL || env.PENNY_DATABASE_APP_URL);
}

export function cookieToken(request: Request, cookiename = USER_COOKIE): string | null {
  const raw = request.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${cookiename}=`)) return trimmed.slice(cookiename.length + 1) || null;
  }
  return null;
}

const AUTH_OPEN_PATHS = new Set([
  "/api/access",
  "/access",
  "/lock",
  "/api/lock/unlock",
  "/api/health",
  "/api/health/ready",
  // Native companion routes authenticate with an Ed25519 device signature and their own app-lock
  // check (423 core_locked); they never use the browser session cookie.
  "/api/v3/companion/pair",
  "/api/v3/companion/token",
  "/api/v3/companion/snapshot",
]);

function isAuthOpenPath(path: string): boolean {
  if (AUTH_OPEN_PATHS.has(path)) return true;
  if (path.startsWith("/api/")) return false;
  return path.startsWith("/_next/") || /\.[a-z0-9]+$/i.test(path);
}

/**
 * Native companion routes skip the browser session without being public: snapshot must present an
 * Ed25519 access token (Bearer pna_) and pair/token are POST-only challenge/signature endpoints.
 */
export function isCompanionNativeOpen(request: NextRequest | Request): boolean {
  const path = new URL(request.url).pathname;
  const method = (request.method || "GET").toUpperCase();
  if (path === "/api/v3/companion/snapshot") {
    return (
      method === "GET" && /^Bearer\s+pna_/i.test(request.headers.get("authorization")?.trim() ?? "")
    );
  }
  if (path === "/api/v3/companion/pair" || path === "/api/v3/companion/token") {
    return method === "POST";
  }
  return false;
}

/**
 * Resolves the signed-in platform user for the proxy when v3 runs on PostgreSQL. Returns either a
 * ready response (401/redirect/403) or the session + validated workspace for the caller to apply
 * to request headers. Membership is checked here; route handlers check it again before acting.
 */
async function resolveV3RequestAuth(request: NextRequest | Request): Promise<
  | { response: NextResponse }
  | {
      response: null;
      enabled: boolean;
      user: PlatformUser | null;
      workspaceId: string | null;
      role: "admin" | "editor" | "viewer" | null;
      token: string | null;
    }
> {
  const db = v3Database();
  if (!db) {
    return {
      response: ResponseClass.json(
        { error: "postgres_not_configured", code: "db_unavailable" },
        { status: 503 },
      ),
    };
  }
  const requestUrl = new URL(request.url);
  const path = requestUrl.pathname;
  const enabled = await accessEnabledInPostgres(db);
  let cloud = false;
  try {
    cloud = resolveProfileName(process.env) === "cloud";
  } catch {
    // Invalid profiles are rejected by readiness before requests are served.
  }
  if (!enabled) {
    // Cloud is personal infrastructure with mandatory authentication: never expose data before
    // the first admin exists (created by `npm run cloud:setup`).
    if (cloud) {
      return {
        response: ResponseClass.json(
          { error: "auth_not_configured", code: "auth_not_configured" },
          { status: 503 },
        ),
      };
    }
    let workspaceId: string | null = null;
    if (path.startsWith("/api/")) {
      const raw = request.headers.get("x-workspace-id")?.trim();
      if (raw) {
        if (!/^\d+$/.test(raw)) {
          return {
            response: ResponseClass.json({ error: "workspace-access-denied" }, { status: 403 }),
          };
        }
        const exists = await db.get("SELECT 1 FROM workspaces WHERE id = $1", [raw]);
        if (!exists) {
          return {
            response: ResponseClass.json({ error: "workspace-access-denied" }, { status: 403 }),
          };
        }
        workspaceId = raw;
      } else {
        const row = await db.get<{ id: string }>(
          "SELECT id::text AS id FROM workspaces ORDER BY id LIMIT 1",
        );
        workspaceId = row?.id ?? (cloud ? null : (process.env.PENNY_WORKSPACE_ID ?? "1"));
        if (cloud && !workspaceId) {
          return {
            response: ResponseClass.json(
              { error: "workspace_not_configured", code: "workspace_not_configured" },
              { status: 503 },
            ),
          };
        }
      }
    }
    return {
      response: null,
      enabled: false,
      user: null,
      workspaceId,
      role: null,
      token: null,
    };
  }
  if (isAuthOpenPath(path) || isCompanionNativeOpen(request)) {
    return {
      response: null,
      enabled: true,
      user: null,
      workspaceId: null,
      role: null,
      token: null,
    };
  }
  const token = cookieToken(request);
  const session = token ? await currentPlatformUser(db, token) : null;
  if (!session) {
    return {
      response: path.startsWith("/api/")
        ? ResponseClass.json({ error: "sign-in-required" }, { status: 401 })
        : ResponseClass.redirect(new URL("/access", request.url)),
    };
  }
  const user = session.user;
  let workspaceId: string | null = null;
  let role: "admin" | "editor" | "viewer" | null = null;
  if (path.startsWith("/api/")) {
    const raw = request.headers.get("x-workspace-id");
    const candidate = raw ? Number(raw) : Number((await defaultPlatformWorkspace(db, user)) ?? 0);
    if (candidate && Number.isSafeInteger(candidate) && candidate > 0) {
      workspaceId = String(candidate);
      role = await platformMembershipRole(db, user, workspaceId);
    }
    const method = (request.method || "GET").toUpperCase();
    const memberRole = role === "admin" ? "editor" : role;
    if (
      !user.isAdmin &&
      path !== "/api/workspaces" &&
      (!workspaceId || !memberRole || !allowedMemberRoute(path, method, memberRole))
    ) {
      return {
        response: ResponseClass.json({ error: "workspace-access-denied" }, { status: 403 }),
      };
    }
    if (!user.isAdmin && path === "/api/workspaces" && method !== "GET") {
      return { response: ResponseClass.json({ error: "owner-required" }, { status: 403 }) };
    }
  }
  return { response: null, enabled: true, user, workspaceId, role, token };
}

/**
 * Proxy auth gate used by src/proxy.ts in PENNY_V3=1 mode. Returns a response for 401/403/redirect
 * or null after setting x-penny-user and the validated x-workspace-id on `requestHeaders`.
 */
export async function applyV3ProxyAuth(
  request: NextRequest | Request,
  requestHeaders: Headers,
): Promise<NextResponse | null> {
  const result = await resolveV3RequestAuth(request);
  if (result.response) return result.response;
  setAuthHeaders(requestHeaders, {
    enabled: result.enabled,
    user: result.user,
    workspaceId: result.workspaceId,
    role: result.role,
  });
  return null;
}
