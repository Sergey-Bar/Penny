import { createPairingChallenge } from "@penny/db";
import { defineRoute } from "@/server/v3/http/define-route";
import { companionTailscaleHost } from "@/server/companion/auth";

export const dynamic = "force-dynamic";

/**
 * Admin-only: starts a one-time companion pairing challenge and returns the QR payload. The host
 * must be the configured Tailscale Serve `.ts.net` host; the code is a short verification value and
 * the challenge is not a token.
 */
export const POST = defineRoute({
  route: "v3/companion/challenges",
  method: "POST",
  roles: ["admin"],
  idempotent: false,
  requireIdempotencyKey: false,
  handler: async ({ client, workspace }) => {
    const host = companionTailscaleHost();
    const challenge = await createPairingChallenge(client, workspace.workspaceId, 300, {
      kind: "companion",
    });
    if (!challenge.code) throw new Error("companion challenge is missing its code");
    return {
      v: 1 as const,
      host,
      challenge: challenge.challenge,
      code: challenge.code,
      expiresAt: challenge.expiresAt,
    };
  },
});
