import { companionRefreshRequestSchema, companionTokenResponseSchema } from "@penny/contracts";
import { rotateCompanionRefreshToken } from "@penny/db";
import { ApiError, handle } from "@/server/lib/api-error";
import { v3Database } from "@/server/v3/db";
import {
  assertCompanionUnlocked,
  companionClientKey,
  companionRateLimit,
  readLimitedJson,
} from "@/server/companion/auth";

export const dynamic = "force-dynamic";

/** Rotates a companion refresh token; the request must also be signed by the device key. */
export const POST = handle("companion-token", async (request: Request) => {
  assertCompanionUnlocked();
  const db = v3Database();
  if (!db) throw new ApiError("PostgreSQL is not configured", 503, "db_unavailable");

  await companionRateLimit(db, "companion:token:ip", companionClientKey(request), 30, 60_000);

  const body = companionRefreshRequestSchema.safeParse(await readLimitedJson(request));
  if (!body.success) {
    throw new ApiError("Invalid token request", 400, "validation_failed", undefined, {
      fields: Object.fromEntries(
        body.error.issues.map((issue) => [issue.path.join(".") || "_", issue.message]),
      ),
    });
  }

  const rotated = await rotateCompanionRefreshToken(db, body.data);
  const response = companionTokenResponseSchema.parse({
    deviceId: rotated.deviceId,
    accessToken: rotated.accessToken,
    accessExpiresAt: rotated.accessExpiresAt,
    refreshToken: rotated.refreshToken,
    refreshExpiresAt: rotated.refreshExpiresAt,
  });
  return Response.json(response, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
});
