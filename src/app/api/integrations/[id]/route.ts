import { handle, readJson } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import {
  deleteBankCredentials,
  getBankCredentials,
  getRequiresManualTwoFactor,
  setCredentialShare,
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
import { BANK_PROVIDERS } from "@/lib/types";
import { writeAudit } from "@/server/audit/audit";

function parseCredentialId(id: string): number | null {
  const credentialId = Number(id);
  if (!Number.isFinite(credentialId) || credentialId <= 0) return null;
  return credentialId;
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
      visibility?: CredentialVisibility;
      ownerProfileId?: string | null;
    };
    try {
      body = (await readJson(request)) as typeof body;
    } catch {
      return NextResponse.json({ success: false, message: "Invalid JSON body." }, { status: 400 });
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

    if (typeof body.requiresManualTwoFactor === "boolean") {
      setRequiresManualTwoFactor(workspaceId, credentialId, body.requiresManualTwoFactor);
    }
    if (body.resetTwoFactorToken === true) {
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
