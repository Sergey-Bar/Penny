import { handle, readJson } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import {
  deleteBankCredentials,
  getBankCredentials,
  getRequiresManualTwoFactor,
  setCredentialShare,
  setHapoalimDevice,
  setHapoalimSchedule,
  setRequiresManualTwoFactor,
  updateCredentialField,
  type CredentialVisibility,
} from "@/server/db/queries/bank-credentials";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import {
  canManageCredential,
  credentialViewer,
  visibleCredentialMeta,
} from "@/server/lib/credential-access";
import { accessEnabled, currentUser } from "@/server/lib/user-access";
import { accessEnabledInPostgres } from "@penny/db";
import { v3Database } from "@/server/v3/db";
import { hapoalimSmsEnabled } from "@/server/sync/hapoalim-sms";
import { BANK_PROVIDERS } from "@/lib/types";
import { writeAudit } from "@/server/audit/audit";
import { safePositiveInt } from "@/server/lib/api-input";

function parseCredentialId(id: string): number | null {
  return safePositiveInt(id);
}

async function accessEnabledNow(): Promise<boolean> {
  const client = v3Database();
  return client ? accessEnabledInPostgres(client) : accessEnabled();
}

export const GET = handle(
  "integrations/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const credentialId = parseCredentialId(id);
    if (credentialId === null) {
      return NextResponse.json({ error: "invalid id" }, { status: 400 });
    }

    const meta = await visibleCredentialMeta(request, workspaceId, credentialId);
    if (!meta) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }

    const credentials = getBankCredentials(workspaceId, credentialId);
    if (!credentials) {
      return NextResponse.json({
        credentials: null,
        label: meta.label,
        provider: meta.provider,
        requiresManualTwoFactor: false,
        hasTwoFactorToken: false,
      });
    }

    // Secrets never go back to the browser; editing a saved bank means retyping its password.
    const secretKeys = new Set(
      (BANK_PROVIDERS.find((p) => p.id === meta.provider)?.credentialFields ?? [])
        .filter((f) => f.type === "password")
        .map((f) => f.key),
    );
    const userFacing = Object.fromEntries(
      Object.entries(credentials).filter(
        ([key]) => !secretKeys.has(key) && !/password|token|secret|pin/i.test(key),
      ),
    );
    const hasToken = Boolean(credentials.otpLongTermToken);

    return NextResponse.json({
      credentials: userFacing,
      label: meta.label,
      provider: meta.provider,
      requiresManualTwoFactor: getRequiresManualTwoFactor(workspaceId, credentialId),
      hasTwoFactorToken: hasToken,
      ...(meta.provider === "hapoalim" &&
      (!(await accessEnabledNow()) || currentUser(request)?.isAdmin)
        ? {
            rememberHapoalimDevice: Boolean(credentials.hapoalimDeviceTokenGrant),
            scheduleHapoalim:
              credentials.hapoalimDeviceTokenGrant?.startsWith("scheduled:") ?? false,
          }
        : {}),
    });
  },
);

export const PATCH = handle(
  "integrations/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const credentialId = parseCredentialId(id);
    if (credentialId === null) {
      return NextResponse.json({ error: "invalid id" }, { status: 400 });
    }

    const meta = await visibleCredentialMeta(request, workspaceId, credentialId);
    if (!meta) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }

    let body: {
      requiresManualTwoFactor?: boolean;
      resetTwoFactorToken?: boolean;
      rememberHapoalimDevice?: boolean;
      scheduleHapoalim?: boolean;
      visibility?: CredentialVisibility;
      ownerProfileId?: string | null;
    };
    try {
      body = (await readJson(request)) as typeof body;
    } catch {
      return NextResponse.json({ success: false, message: "Invalid JSON body." }, { status: 400 });
    }

    if (
      meta.provider === "hapoalim" &&
      (await accessEnabledNow()) &&
      !currentUser(request)?.isAdmin &&
      (body.rememberHapoalimDevice !== undefined ||
        body.scheduleHapoalim !== undefined ||
        body.resetTwoFactorToken === true ||
        body.requiresManualTwoFactor !== undefined)
    )
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    const schedule = body.scheduleHapoalim;
    if (schedule !== undefined) {
      if (
        typeof schedule !== "boolean" ||
        Object.keys(body).length !== 1 ||
        meta.provider !== "hapoalim" ||
        (schedule && !hapoalimSmsEnabled())
      )
        return NextResponse.json({ error: "Invalid schedule preference" }, { status: 400 });
      if (!setHapoalimSchedule(workspaceId, credentialId, schedule))
        return NextResponse.json({ error: "Device preference unavailable" }, { status: 409 });
    }
    const remember = body.rememberHapoalimDevice;
    if (remember !== undefined) {
      if (
        typeof remember !== "boolean" ||
        Object.keys(body).length !== 1 ||
        meta.provider !== "hapoalim" ||
        (remember && (!hapoalimSmsEnabled() || !meta.requiresManualTwoFactor))
      )
        return NextResponse.json({ error: "Invalid device preference" }, { status: 400 });
      if (!setHapoalimDevice(workspaceId, credentialId, remember))
        return NextResponse.json({ error: "Device preference unavailable" }, { status: 409 });
    }
    if (body.visibility !== undefined || body.ownerProfileId !== undefined) {
      if (!canManageCredential(await credentialViewer(request, workspaceId), meta)) {
        return NextResponse.json({ error: "forbidden" }, { status: 403 });
      }
      if (
        body.visibility !== undefined &&
        body.visibility !== "private" &&
        body.visibility !== "shared"
      ) {
        return NextResponse.json({ error: "invalid visibility" }, { status: 400 });
      }
      if (
        body.ownerProfileId !== undefined &&
        body.ownerProfileId !== null &&
        typeof body.ownerProfileId !== "string"
      ) {
        return NextResponse.json({ error: "invalid owner" }, { status: 400 });
      }
      setCredentialShare(workspaceId, credentialId, {
        visibility: body.visibility,
        ownerProfileId: body.ownerProfileId,
      });
    }

    if (
      meta.provider === "hapoalim" &&
      (body.requiresManualTwoFactor === false || body.resetTwoFactorToken === true)
    )
      setHapoalimDevice(workspaceId, credentialId, false);
    if (typeof body.requiresManualTwoFactor === "boolean") {
      setRequiresManualTwoFactor(workspaceId, credentialId, body.requiresManualTwoFactor);
    }
    if (meta.provider !== "hapoalim" && body.resetTwoFactorToken === true) {
      updateCredentialField(workspaceId, credentialId, "otpLongTermToken", null);
    }

    await writeAudit({
      workspaceId,
      actor: "user",
      action: "credential.update",
      entityType: "bank_credentials",
      entityId: String(credentialId),
      after: {
        requiresManualTwoFactor:
          typeof body.requiresManualTwoFactor === "boolean" ? body.requiresManualTwoFactor : null,
        resetTwoFactorToken: body.resetTwoFactorToken === true,
        ...(schedule !== undefined ? { scheduleHapoalim: schedule } : {}),
        ...(remember !== undefined ? { rememberHapoalimDevice: remember } : {}),
        visibility: body.visibility ?? null,
        ownerProfileId: body.ownerProfileId ?? null,
      },
    });
    return NextResponse.json({ success: true });
  },
);

export const DELETE = handle(
  "integrations/[id]",
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const workspaceId = getWorkspaceIdFromRequest(request);
    const { id } = await params;
    const credentialId = parseCredentialId(id);
    if (credentialId === null) {
      return NextResponse.json({ error: "invalid id" }, { status: 400 });
    }

    const meta = await visibleCredentialMeta(request, workspaceId, credentialId);
    if (!meta) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    deleteBankCredentials(workspaceId, credentialId);
    await writeAudit({
      workspaceId,
      actor: "user",
      action: "credential.delete",
      entityType: "bank_credentials",
      entityId: String(credentialId),
      before: { provider: meta.provider, label: meta.label },
    });
    return NextResponse.json({ success: true });
  },
);
