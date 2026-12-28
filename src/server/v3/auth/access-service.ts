import { NextResponse } from "next/server";
import {
  USER_COOKIE,
  accessEnabledInPostgres,
  addWorkspaceMember,
  authenticatePlatformUser,
  checkPlatformPassword,
  consumePlatformTwoFactorChallenge,
  createPlatformSession,
  createPlatformUser,
  currentPlatformUser,
  disablePlatformTwoFactor,
  enablePlatformTwoFactor,
  getPlatformUserForAdminChange,
  listPlatformAccessAudit,
  listPlatformMembers,
  listPlatformUsers,
  platformTwoFactorStatus,
  recordAccessAudit,
  removeWorkspaceMember,
  revokeAllPlatformSessions,
  revokePlatformSession,
  setupPlatformTwoFactor,
  verifyPlatformSecondFactor,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { v3Database } from "@/server/v3/db";
import { cookieToken } from "@/server/v3/auth/proxy-auth";
import { platformDataKey } from "@/server/v3/auth/data-key";
import { requestClientIp } from "@/server/v3/auth/client-ip";
import { resolveProfileName } from "@/lib/runtime-profile";

const clientIp = requestClientIp;

function withSessionCookie(
  response: NextResponse,
  request: Request,
  token: string | null,
): NextResponse {
  response.cookies.set(USER_COOKIE, token ?? "", {
    httpOnly: true,
    sameSite: "strict",
    secure: new URL(request.url).protocol === "https:" || cloudProfile(),
    path: "/",
    maxAge: token ? 7 * 86400 : 0,
  });
  return response;
}

function cloudProfile(): boolean {
  try {
    return resolveProfileName(process.env) === "cloud";
  } catch {
    return false;
  }
}

function dbRequired() {
  const db = v3Database();
  if (!db) throw new ApiError("PostgreSQL is not configured", 503, "db_unavailable");
  return db;
}

export async function handlePlatformAccessGet(request: Request): Promise<NextResponse> {
  const db = dbRequired();
  const enabled = await accessEnabledInPostgres(db);
  const token = cookieToken(request);
  const session = enabled && token ? await currentPlatformUser(db, token) : null;
  const user = session?.user ?? null;
  const [twoFactor, users, members, audit] = await Promise.all([
    user ? platformTwoFactorStatus(db, user.id) : Promise.resolve(null),
    user?.isAdmin ? listPlatformUsers(db) : Promise.resolve([]),
    user?.isAdmin ? listPlatformMembers(db) : Promise.resolve([]),
    user?.isAdmin ? listPlatformAccessAudit(db) : Promise.resolve([]),
  ]);
  return NextResponse.json({
    enabled,
    user,
    twoFactor,
    users,
    members,
    audit,
  });
}

export async function handlePlatformAccessPost(request: Request): Promise<NextResponse> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const db = dbRequired();
  const token = cookieToken(request);
  const session = token ? await currentPlatformUser(db, token) : null;
  const user = session?.user ?? null;
  const ip = clientIp(request);
  const userAgent = request.headers.get("user-agent") ?? undefined;

  if (body.action === "bootstrap") {
    if (cloudProfile()) {
      return NextResponse.json(
        { error: "bootstrap_refused_in_cloud", code: "bootstrap_refused_in_cloud" },
        { status: 403 },
      );
    }
    const outcome = await db.transaction(async (tx) => {
      await tx.query("SELECT pg_advisory_xact_lock(hashtext('penny-access-bootstrap'))");
      if (await accessEnabledInPostgres(tx)) throw new ApiError("Already configured", 409);
      const id = await createPlatformUser(tx, {
        name: body.name,
        username: body.username,
        password: body.password,
        admin: true,
      });
      const newToken = await createPlatformSession(tx, id, { ip, userAgent });
      return newToken;
    });
    return withSessionCookie(NextResponse.json({ success: true }), request, outcome);
  }

  if (body.action === "login") {
    const result = await authenticatePlatformUser(db, {
      username: body.username,
      password: body.password,
      ip,
      meta: { userAgent },
    });
    if ("challenge" in result) {
      return NextResponse.json({ success: false, twoFactor: true, challenge: result.challenge });
    }
    return withSessionCookie(NextResponse.json({ success: true }), request, result.token);
  }

  if (body.action === "login-2fa") {
    if (typeof body.challenge !== "string" || typeof body.code !== "string") {
      throw new ApiError("Invalid two-factor code", 401, "unauthorized");
    }
    const key = platformDataKey();
    const outcome = await consumePlatformTwoFactorChallenge(db, body.challenge, body.code, key);
    if (!outcome) throw new ApiError("Invalid or expired two-factor code", 401, "unauthorized");
    const usernameLower = outcome.username.toLowerCase();
    await db.query("DELETE FROM access_attempts WHERE username = $1", [usernameLower]);
    await db.query("DELETE FROM access_ip_attempts WHERE ip = $1", [outcome.ip ?? "local"]);
    await recordAccessAudit(db, { userId: outcome.userId, action: "login-2fa" });
    const newToken = await createPlatformSession(db, outcome.userId, {
      ip: outcome.ip ?? "local",
      userAgent,
    });
    return withSessionCookie(NextResponse.json({ success: true }), request, newToken);
  }

  if (body.action === "logout") {
    if (token) await revokePlatformSession(db, token);
    return withSessionCookie(NextResponse.json({ success: true }), request, null);
  }

  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  if (body.action === "2fa-setup") {
    const key = platformDataKey();
    const setup = await setupPlatformTwoFactor(db, user.id, user.username, key);
    await recordAccessAudit(db, { userId: user.id, action: "2fa-setup" });
    return NextResponse.json(setup);
  }

  if (body.action === "2fa-enable") {
    if (typeof body.code !== "string") {
      return NextResponse.json({ error: "Invalid code" }, { status: 400 });
    }
    const key = platformDataKey();
    const enabled = await enablePlatformTwoFactor(db, user.id, body.code, key);
    if (!enabled) return NextResponse.json({ error: "Invalid code" }, { status: 400 });
    await revokeAllPlatformSessions(db, user.id, token ?? undefined);
    await recordAccessAudit(db, { userId: user.id, action: "2fa-enabled" });
    return NextResponse.json({ success: true });
  }

  if (body.action === "2fa-disable") {
    if (!(await checkPlatformPassword(db, user.id, body.password))) {
      return NextResponse.json({ error: "Invalid password" }, { status: 401 });
    }
    const key = platformDataKey();
    if (
      typeof body.code !== "string" ||
      (await verifyPlatformSecondFactor(db, user.id, body.code, key)) === "invalid"
    ) {
      return NextResponse.json({ error: "Invalid code" }, { status: 400 });
    }
    await disablePlatformTwoFactor(db, user.id);
    await revokeAllPlatformSessions(db, user.id, token ?? undefined);
    await recordAccessAudit(db, { userId: user.id, action: "2fa-disabled" });
    return NextResponse.json({ success: true });
  }

  if (!user.isAdmin) {
    return NextResponse.json({ error: "Owner access required" }, { status: 403 });
  }

  if (body.action === "create-user") {
    const id = await db.transaction(async (tx) => {
      const created = await createPlatformUser(tx, {
        name: body.name,
        username: body.username,
        password: body.password,
      });
      await recordAccessAudit(tx, { userId: user.id, action: "create-user" });
      return created;
    });
    return NextResponse.json({ id });
  }

  if (body.action === "membership") {
    const userId = body.userId;
    const workspaceId = body.workspaceId;
    const role = body.role;
    if (
      typeof userId !== "number" ||
      !Number.isInteger(userId) ||
      typeof workspaceId !== "number" ||
      !Number.isInteger(workspaceId) ||
      (role !== "viewer" && role !== "editor" && role !== "none")
    ) {
      throw new ApiError("Invalid membership", 400, "bad_request");
    }
    const target = await getPlatformUserForAdminChange(db, userId);
    const workspace = await db.get("SELECT 1 FROM workspaces WHERE id = $1", [workspaceId]);
    if (!target || target.isAdmin || !workspace) {
      throw new ApiError("Invalid membership", 400, "bad_request");
    }
    await db.transaction(async (tx) => {
      if (role === "none") await removeWorkspaceMember(tx, userId, workspaceId);
      else await addWorkspaceMember(tx, userId, workspaceId, role);
      await recordAccessAudit(tx, {
        userId: user.id,
        action: `membership:${userId}:${role}`,
        workspaceId,
      });
    });
    return NextResponse.json({ success: true });
  }

  if (body.action === "revoke-sessions") {
    if (typeof body.userId !== "number" || !Number.isInteger(body.userId)) {
      throw new ApiError("Invalid user", 400, "bad_request");
    }
    await revokeAllPlatformSessions(db, body.userId);
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
