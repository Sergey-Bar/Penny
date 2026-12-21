import { getBankCredential } from "@penny/db";
import { BANK_PROVIDERS } from "@/lib/types";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const pending = (provider: string) => ({
  success: false,
  code: "bank_test_unavailable",
  provider,
  message:
    "Testing a bank login runs in the isolated scraper service and is not wired to the v3 setup API yet. Save the credential, then test the connection from Connections.",
});

/** Input validation and credential ownership are enforced; the live login stays behind the scraper service. */
export const POST = defineRoute({
  route: "v3/setup/bank/test",
  method: "POST",
  roles: ["admin", "editor"],
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = (body ?? {}) as { provider?: unknown; credentialId?: unknown };
    const credentialId = raw.credentialId === undefined ? undefined : Number(raw.credentialId);
    if (credentialId !== undefined && (!Number.isSafeInteger(credentialId) || credentialId <= 0))
      throw new ApiError("Invalid credential", 400, "bad_request");
    const existing =
      credentialId !== undefined
        ? await getBankCredential(client, workspace.workspaceId, credentialId)
        : null;
    if (credentialId !== undefined && !existing)
      throw new ApiError("Credential not found", 404, "not_found");
    if (!existing && typeof raw.provider !== "string")
      throw new ApiError("Missing provider", 400, "bad_request");
    const provider = existing?.provider ?? (raw.provider as string);
    if (!BANK_PROVIDERS.some((b) => b.id === provider))
      throw new ApiError("Unknown provider", 400, "bad_request");
    return new Response(JSON.stringify(pending(provider)), {
      status: 501,
      headers: { "content-type": "application/json" },
    });
  },
});
