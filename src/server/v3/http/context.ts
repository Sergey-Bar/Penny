import "server-only";

import crypto from "node:crypto";
import type { WorkspaceRole } from "@penny/contracts";
import { ApiError } from "@/server/lib/api-error";
import { requestIdFrom } from "@/server/lib/request-context";
import { v3Database, v3WorkspaceId } from "@/server/v3/db";

interface Principal {
  type: "user" | "device" | "local";
  id: string;
  userId?: number;
  deviceId?: string;
  isAdmin: boolean;
  scopes?: string[];
}

export interface WorkspaceContext {
  workspaceId: string;
  role: WorkspaceRole;
  principal: Principal;
  requestId: string;
}

export interface ResolveOptions {
  workspace: "required" | "none";
  roles?: readonly WorkspaceRole[];
  allowDevice?: boolean;
}

type DbLike = {
  get?: <T>(text: string, params?: unknown[]) => Promise<T | undefined>;
  query?: (text: string, params?: unknown[]) => Promise<unknown>;
};

interface AuthModule {
  currentPlatformUser?: (
    client: unknown,
    token: string,
  ) => Promise<{ user: { id: number; name: string; username: string; isAdmin: boolean } } | null>;
  platformMembershipRole?: (
    client: unknown,
    user: { id: number; isAdmin: boolean },
    workspaceId: string,
  ) => Promise<WorkspaceRole | null>;
  defaultPlatformWorkspace?: (
    client: unknown,
    user: { id: number; isAdmin: boolean },
  ) => Promise<string | null>;
  authorizeDevice?: (
    client: unknown,
    token: string,
  ) => Promise<{ workspaceId: string; deviceId: string; scopes: string[] } | null>;
}

function pickAuthFunction<T>(module: unknown, name: string): T | undefined {
  if (!module || typeof module !== "object") return undefined;
  try {
    const value = (module as Record<string, unknown>)[name];
    return typeof value === "function" ? (value as T) : undefined;
  } catch {
    return undefined;
  }
}

async function authModule(): Promise<AuthModule> {
  try {
    const loaded = await import("@penny/db");
    return {
      currentPlatformUser: pickAuthFunction(loaded, "currentPlatformUser"),
      platformMembershipRole: pickAuthFunction(loaded, "platformMembershipRole"),
      defaultPlatformWorkspace: pickAuthFunction(loaded, "defaultPlatformWorkspace"),
      authorizeDevice: pickAuthFunction(loaded, "authorizeDevice"),
    };
  } catch {
    return {};
  }
}

function cookieToken(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith("penny-user=")) return trimmed.slice("penny-user=".length) || null;
  }
  return null;
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

async function accessEnabled(db: DbLike): Promise<boolean> {
  if (typeof db.get !== "function") return false;
  try {
    const row = await db.get<{ enabled: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM app_users) AS enabled",
    );
    return row?.enabled === true;
  } catch {
    return false;
  }
}

function requestIdOf(request: Request): string {
  return requestIdFrom(request) || request.headers.get("x-request-id") || crypto.randomUUID();
}

function roleForDevice(scopes: string[]): WorkspaceRole {
  if (scopes.includes("sync:write") || scopes.includes("write") || scopes.includes("admin")) {
    return scopes.includes("admin") ? "admin" : "editor";
  }
  return "viewer";
}

/**
 * Resolves the authenticated principal and the workspace they are allowed to act on.
 * Workspace candidates from `x-workspace-id` are validated against membership; nothing is taken
 * from the request body or query. With no users in PostgreSQL (single-user/local mode) the
 * configured workspace is the local admin workspace, matching the v3 local-first install.
 */
export async function resolveWorkspaceContext(
  request: Request,
  options: ResolveOptions,
): Promise<WorkspaceContext> {
  const requestId = requestIdOf(request);
  const db = v3Database() as unknown as DbLike | null;
  const auth = await authModule();
  const cookie = cookieToken(request);
  const bearer = bearerToken(request);

  let principal: Principal | null = null;
  let role: WorkspaceRole = "admin";
  let workspaceId = "";

  if (bearer) {
    if (typeof auth.authorizeDevice !== "function" || !db) {
      throw new ApiError("Invalid device token", 401, "unauthorized");
    }
    const device = await auth.authorizeDevice(db, bearer);
    if (!device) throw new ApiError("Invalid device token", 401, "unauthorized");
    if (!db.query)
      throw new ApiError("Device authentication is unavailable", 503, "db_unavailable");
    const headerWorkspace = request.headers.get("x-workspace-id")?.trim();
    if (headerWorkspace && headerWorkspace !== device.workspaceId) {
      throw new ApiError("The token belongs to another workspace", 403, "forbidden");
    }
    principal = {
      type: "device",
      id: `device:${device.deviceId}`,
      deviceId: device.deviceId,
      isAdmin: false,
      scopes: device.scopes,
    };
    role = roleForDevice(device.scopes);
    workspaceId = device.workspaceId;
  } else if (cookie) {
    if (
      typeof auth.currentPlatformUser !== "function" ||
      typeof auth.platformMembershipRole !== "function" ||
      !db
    ) {
      throw new ApiError("Sign-in is required", 401, "unauthorized");
    }
    const session = await auth.currentPlatformUser(db, cookie);
    if (!session) throw new ApiError("Sign-in is required", 401, "unauthorized");
    const user = session.user;
    principal = {
      type: "user",
      id: `user:${user.id}`,
      userId: user.id,
      isAdmin: user.isAdmin,
    };
    const candidate = request.headers.get("x-workspace-id")?.trim() || null;
    if (options.workspace === "required") {
      if (candidate && !/^\d+$/.test(candidate)) {
        throw new ApiError("Invalid workspace id", 400, "bad_request");
      }
      const requested =
        candidate ??
        (typeof auth.defaultPlatformWorkspace === "function"
          ? await auth.defaultPlatformWorkspace(db, user)
          : null) ??
        process.env.PENNY_WORKSPACE_ID ??
        "1";
      const membership = await auth.platformMembershipRole(db, user, requested);
      if (!membership) {
        throw new ApiError(
          "You do not have access to this workspace",
          403,
          "workspace-access-denied",
        );
      }
      role = membership;
      workspaceId = requested;
    } else {
      workspaceId = "";
    }
  } else {
    // No credentials: only single-user/local installs (no app_users rows) skip authentication.
    const enabled = !options.workspace || !db ? false : await accessEnabled(db);
    if (enabled && options.workspace === "required") {
      throw new ApiError("Sign-in is required", 401, "unauthorized");
    }
    principal = { type: "local", id: "local", isAdmin: true };
    role = "admin";
    workspaceId = options.workspace === "required" ? v3WorkspaceId(request) : "";
  }

  if (options.workspace === "required" && !/^\d+$/.test(workspaceId)) {
    throw new ApiError("A workspace is required", 400, "bad_request");
  }
  if (principal.type === "device" && options.allowDevice !== true) {
    throw new ApiError("A device token cannot call this route", 403, "forbidden");
  }
  if (
    options.roles &&
    options.roles.length > 0 &&
    role !== "admin" &&
    !options.roles.includes(role)
  ) {
    throw new ApiError("You do not have permission for this", 403, "forbidden");
  }
  return { workspaceId, role, principal, requestId };
}
