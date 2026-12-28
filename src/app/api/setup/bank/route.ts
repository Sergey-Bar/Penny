import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import {
  defaultLabelForProvider,
  getBankCredentials,
  saveBankCredentials,
} from "@/server/db/queries/bank-credentials";
import { currentCredentialOwner, visibleCredentialMeta } from "@/server/lib/credential-access";
import { BANK_PROVIDERS } from "@/lib/types";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { safePositiveInt } from "@/server/lib/api-input";
import { demoBlockedResponse, demoWorkspaceBlockedResponse } from "@/server/demo/guard";
import { writeAudit } from "@/server/audit/audit";

export const POST = handle("setup/bank", async (request: Request) => {
  // The demo never stores a real bank login: its connections are seeded placeholders.
  const blocked = demoBlockedResponse();
  if (blocked) return blocked;

  const workspaceId = getWorkspaceIdFromRequest(request);
  const demoBlocked = demoWorkspaceBlockedResponse(workspaceId);
  if (demoBlocked) return demoBlocked;
  const body = (await request.json().catch(() => null)) as {
    provider?: unknown;
    credentials?: unknown;
    label?: unknown;
    credentialId?: unknown;
    requiresManualTwoFactor?: unknown;
  } | null;

  if (!body || !body.credentials) {
    return NextResponse.json(
      { success: false, message: "Missing provider or credentials" },
      { status: 400 },
    );
  }
  if (typeof body.credentials !== "object" || Array.isArray(body.credentials)) {
    return NextResponse.json({ success: false, message: "Invalid credentials" }, { status: 400 });
  }

  const credentialId =
    body.credentialId === undefined
      ? undefined
      : (safePositiveInt(body.credentialId) ?? Number.NaN);
  if (credentialId !== undefined && Number.isNaN(credentialId))
    return NextResponse.json({ success: false, message: "Invalid credential" }, { status: 400 });

  const meta =
    credentialId !== undefined
      ? await visibleCredentialMeta(request, workspaceId, credentialId)
      : null;
  if (credentialId !== undefined && !meta) {
    return NextResponse.json({ success: false, message: "Credential not found" }, { status: 404 });
  }
  if (!meta && typeof body.provider !== "string") {
    return NextResponse.json({ success: false, message: "Missing provider" }, { status: 400 });
  }
  // An update keeps the provider that is already stored; the client never chooses it again.
  const provider = meta?.provider ?? (body.provider as string);
  const info = BANK_PROVIDERS.find((b) => b.id === provider);
  if (!info) {
    return NextResponse.json({ success: false, message: "Unknown provider" }, { status: 400 });
  }
  const passwordKeys = info.credentialFields.filter((f) => f.type === "password").map((f) => f.key);

  const existing =
    credentialId !== undefined ? getBankCredentials(workspaceId, credentialId) : null;

  // Only strings reach the stored JSON; an object/array value must not crash `.trim()` below.
  const merged: Record<string, string> = {};
  for (const [key, value] of Object.entries(body.credentials as Record<string, unknown>)) {
    if (provider === "hapoalim" && key !== "userCode" && key !== "password") continue;
    if (typeof value === "string") merged[key] = value;
  }
  for (const key of passwordKeys) {
    if (!merged[key] || merged[key].trim() === "") {
      if (existing && existing[key]) {
        merged[key] = existing[key];
      }
    }
  }

  for (const key of passwordKeys) {
    if (!merged[key]) {
      return NextResponse.json(
        { success: false, message: `Missing required field: ${key}` },
        { status: 400 },
      );
    }
  }

  if (provider === "hapoalim") {
    // Browser input must never create device state or transfer it to another login.
    if (
      existing?.hapoalimDeviceTokenGrant &&
      meta?.requiresManualTwoFactor &&
      body.requiresManualTwoFactor !== false &&
      merged.userCode === existing.userCode &&
      merged.password === existing.password
    ) {
      merged.hapoalimDeviceTokenGrant = existing.hapoalimDeviceTokenGrant;
      if (existing.otpLongTermToken) merged.otpLongTermToken = existing.otpLongTermToken;
    }
  } else if (existing?.otpLongTermToken && !merged.otpLongTermToken) {
    merged.otpLongTermToken = existing.otpLongTermToken;
  }

  const label =
    (typeof body.label === "string" ? body.label.trim() : "") ||
    meta?.label ||
    defaultLabelForProvider(workspaceId, provider);

  try {
    const id = saveBankCredentials(workspaceId, provider, merged, {
      credentialId,
      label,
      // A new credential belongs to the signed-in member; an update keeps the stored owner.
      ownerProfileId:
        credentialId === undefined ? await currentCredentialOwner(request, workspaceId) : undefined,
      requiresManualTwoFactor:
        typeof body.requiresManualTwoFactor === "boolean"
          ? body.requiresManualTwoFactor
          : undefined,
    });
    await writeAudit({
      workspaceId,
      actor: "user",
      action: credentialId === undefined ? "credential.create" : "credential.update",
      entityType: "bank_credentials",
      entityId: String(id),
      after: { provider, label },
    });
    return NextResponse.json({ success: true, credentialId: id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save credentials";
    if (/UNIQUE constraint/i.test(message)) {
      return NextResponse.json(
        {
          success: false,
          message: "An account with this label already exists for this bank.",
        },
        { status: 409 },
      );
    }
    throw err;
  }
});
