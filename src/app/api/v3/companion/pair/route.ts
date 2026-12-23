import {
  COMPANION_SCOPE,
  companionPairRequestSchema,
  companionPairResponseSchema,
} from "@penny/contracts";
import {
  completeDevicePairing,
  resolvePairingChallenge,
  withWorkspaceTransaction,
} from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { v3Database } from "@/server/v3/db";
import { defineRoute } from "@/server/v3/http/define-route";
import {
  assertCompanionUnlocked,
  companionClientKey,
  companionRateLimit,
  companionTailscaleHost,
  decodeBase64Flexible,
} from "@/server/companion/auth";

export const dynamic = "force-dynamic";

export const POST = defineRoute({
  route: "v3/companion/pair",
  method: "POST",
  workspace: "none",
  nativeCompanion: true,
  requiresDatabase: false,
  idempotent: false,
  requireIdempotencyKey: false,
  maxBodyBytes: 16 * 1024,
  handler: async ({ request, rawBody }) => {
    assertCompanionUnlocked();
    const db = v3Database();
    if (!db) throw new ApiError("PostgreSQL is not configured", 503, "db_unavailable");

    await companionRateLimit(db, "companion:pair:ip", companionClientKey(request), 10, 60_000);

    const parsed = (() => {
      try {
        return companionPairRequestSchema.safeParse(rawBody.trim() ? JSON.parse(rawBody) : {});
      } catch {
        throw new ApiError("Invalid JSON", 400, "bad_json");
      }
    })();
    if (!parsed.success) {
      throw new ApiError("Invalid pairing request", 400, "validation_failed", undefined, {
        fields: Object.fromEntries(
          parsed.error.issues.map((issue) => [issue.path.join(".") || "_", issue.message]),
        ),
      });
    }
    const input = parsed.data;

    const expectedHost = companionTailscaleHost();
    if (input.host.toLowerCase() !== expectedHost) {
      throw new ApiError(
        "The pairing host does not match this Core",
        400,
        "companion_host_mismatch",
      );
    }

    const challenge = await resolvePairingChallenge(db, input.challenge);
    if (!challenge || challenge.kind !== "companion") {
      throw new ApiError("The pairing challenge is invalid", 401, "unauthorized");
    }
    const expiresAt =
      challenge.expiresAt instanceof Date
        ? challenge.expiresAt.getTime()
        : Date.parse(String(challenge.expiresAt));
    if (challenge.usedAt || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      throw new ApiError(
        "The pairing challenge is invalid, expired or already used",
        401,
        "unauthorized",
      );
    }

    const publicKey = decodeBase64Flexible(input.publicKey);
    const signature = decodeBase64Flexible(input.signature);
    if (publicKey.length !== 32) {
      throw new ApiError("Device public key must be 32-byte Ed25519", 400, "bad_request");
    }

    const paired = await withWorkspaceTransaction(
      db,
      { workspaceId: challenge.workspaceId, actor: "companion-pair", principalType: "device" },
      (tx) =>
        completeDevicePairing(tx, {
          workspaceId: challenge.workspaceId,
          challenge: input.challenge,
          code: input.code,
          name: input.name,
          platform: input.platform,
          publicKey,
          keyId: input.keyId,
          signature,
          scopes: [COMPANION_SCOPE],
        }),
    );

    return companionPairResponseSchema.parse({
      deviceId: paired.deviceId,
      accessToken: paired.accessToken,
      accessExpiresAt: paired.accessExpiresAt,
      refreshToken: paired.refreshToken,
      refreshExpiresAt: paired.refreshExpiresAt,
      scopes: [COMPANION_SCOPE],
    });
  },
});
