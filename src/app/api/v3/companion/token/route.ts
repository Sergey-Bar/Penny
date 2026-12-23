import { companionRefreshRequestSchema, companionTokenResponseSchema } from "@penny/contracts";
import { rotateCompanionRefreshToken } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { v3Database } from "@/server/v3/db";
import { defineRoute } from "@/server/v3/http/define-route";
import {
  assertCompanionUnlocked,
  companionClientKey,
  companionRateLimit,
} from "@/server/companion/auth";

export const dynamic = "force-dynamic";

/** Rotates a companion refresh token; the request must also be signed by the device key. */
export const POST = defineRoute({
  route: "v3/companion/token",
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

    await companionRateLimit(db, "companion:token:ip", companionClientKey(request), 30, 60_000);

    const parsed = (() => {
      try {
        return companionRefreshRequestSchema.safeParse(rawBody.trim() ? JSON.parse(rawBody) : {});
      } catch {
        throw new ApiError("Invalid JSON", 400, "bad_json");
      }
    })();
    if (!parsed.success) {
      throw new ApiError("Invalid token request", 400, "validation_failed", undefined, {
        fields: Object.fromEntries(
          parsed.error.issues.map((issue) => [issue.path.join(".") || "_", issue.message]),
        ),
      });
    }
    const input = parsed.data;

    const rotated = await rotateCompanionRefreshToken(db, input);
    return companionTokenResponseSchema.parse({
      deviceId: rotated.deviceId,
      accessToken: rotated.accessToken,
      accessExpiresAt: rotated.accessExpiresAt,
      refreshToken: rotated.refreshToken,
      refreshExpiresAt: rotated.refreshExpiresAt,
    });
  },
});
