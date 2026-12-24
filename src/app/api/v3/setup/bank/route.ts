import {
  getBankCredential,
  listBankCredentialMeta,
  saveBankCredential,
  type BankCredentialInput,
} from "@penny/db";
import { BANK_PROVIDERS } from "@/lib/types";
import { ApiError } from "@/server/lib/api-error";
import { encryptSecret } from "@/server/v3/crypto";
import { defineRoute } from "@/server/v3/http/define-route";
import { safePositiveInt } from "@/server/lib/api-input";

export const dynamic = "force-dynamic";

const LABEL_MAX = 128;

function defaultLabel(provider: string, existing: string[]): string {
  const base = BANK_PROVIDERS.find((p) => p.id === provider)?.name ?? provider;
  if (!existing.includes(base)) return base;
  let n = 2;
  while (existing.includes(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}

export const GET = defineRoute({
  route: "v3/setup/bank",
  method: "GET",
  roles: ["admin", "editor", "viewer"],
  handler: async ({ client, workspace }) => ({
    credentials: await listBankCredentialMeta(client, workspace.workspaceId),
  }),
});

export const POST = defineRoute({
  route: "v3/setup/bank",
  method: "POST",
  roles: ["admin", "editor"],
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as {
      provider?: unknown;
      credentials?: unknown;
      label?: unknown;
      credentialId?: unknown;
      requiresManualTwoFactor?: unknown;
    };
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new ApiError("Missing provider or credentials", 400, "bad_request");
    const credentialId =
      raw.credentialId === undefined ? undefined : safePositiveInt(raw.credentialId);
    if (credentialId === null) throw new ApiError("Invalid credential", 400, "bad_request");
    const existing =
      credentialId !== undefined
        ? await getBankCredential(client, workspace.workspaceId, credentialId)
        : null;
    if (credentialId !== undefined && !existing)
      throw new ApiError("Credential not found", 404, "not_found");
    if (!raw.credentials || typeof raw.credentials !== "object" || Array.isArray(raw.credentials))
      throw new ApiError("Invalid credentials", 400, "bad_request");
    if (!existing && typeof raw.provider !== "string")
      throw new ApiError("Missing provider", 400, "bad_request");
    const provider = existing?.provider ?? (raw.provider as string);
    const info = BANK_PROVIDERS.find((b) => b.id === provider);
    if (!info) throw new ApiError("Unknown provider", 400, "bad_request");
    const merged: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw.credentials as Record<string, unknown>)) {
      if (typeof value === "string") merged[key] = value;
    }
    for (const field of info.credentialFields.filter((f) => f.type === "password")) {
      if (!merged[field.key]?.trim())
        throw new ApiError(`Missing required field: ${field.key}`, 400, "bad_request");
    }
    const providedLabel = typeof raw.label === "string" ? raw.label.trim() : "";
    if (providedLabel.length > LABEL_MAX)
      throw new ApiError(`Label must be ${LABEL_MAX} characters or fewer`, 400, "bad_request");
    let label = providedLabel || existing?.label || "";
    if (!label) {
      const list = await listBankCredentialMeta(client, workspace.workspaceId);
      label = defaultLabel(
        provider,
        list.filter((c) => c.provider === provider).map((c) => c.label),
      );
    }
    const secret = encryptSecret(JSON.stringify(merged));
    const input: BankCredentialInput = {
      provider,
      label,
      encrypted: secret.encrypted,
      iv: secret.iv,
      authTag: secret.authTag,
      requiresManualTwoFactor:
        typeof raw.requiresManualTwoFactor === "boolean"
          ? raw.requiresManualTwoFactor
          : existing?.requiresManualTwoFactor,
    };
    try {
      const saved = await saveBankCredential(client, workspace.workspaceId, input, credentialId);
      return { success: true, credentialId: saved.id };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save credentials";
      if (/duplicate key|unique/i.test(message))
        throw new ApiError("A credential with this label already exists", 409, "conflict");
      if (/not found/i.test(message)) throw new ApiError(message, 404, "not_found");
      throw error;
    }
  },
});
