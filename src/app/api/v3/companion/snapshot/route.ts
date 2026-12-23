import { israelToday, monthKey } from "@penny/core/dates";
import { verifyCompanionRequest } from "@penny/db";
import { ApiError } from "@/server/lib/api-error";
import { v3Database } from "@/server/v3/db";
import { defineRoute } from "@/server/v3/http/define-route";
import {
  assertCompanionUnlocked,
  bodySha256,
  companionRateLimit,
  companionSignedHeaders,
  etagMatches,
} from "@/server/companion/auth";
import { getCachedCompanionSnapshot } from "@/server/companion/snapshot-cache";

export const dynamic = "force-dynamic";

/**
 * Read-only, metadata-free companion snapshot. Requires companion:read, an Ed25519 signature with
 * a one-time nonce, and an unlocked Core. 304 responses carry no body.
 */
export const GET = defineRoute({
  route: "v3/companion/snapshot",
  method: "GET",
  workspace: "none",
  nativeCompanion: true,
  requiresDatabase: false,
  handler: async ({ request }) => {
    assertCompanionUnlocked();
    const db = v3Database();
    if (!db) throw new ApiError("PostgreSQL is not configured", 503, "db_unavailable");

    const headers = companionSignedHeaders(request);
    const url = new URL(request.url);
    const verified = await verifyCompanionRequest(db, {
      accessToken: headers.token,
      method: "GET",
      path: `${url.pathname}${url.search}`,
      bodyHash: bodySha256(""),
      timestamp: headers.timestamp,
      nonce: headers.nonce,
      signature: headers.signature,
    });

    await companionRateLimit(
      db,
      "companion:snapshot:device",
      `${verified.workspaceId}:${verified.deviceId}`,
      120,
      60_000,
    );

    const today = israelToday();
    const { snapshot, etag, serialized } = await getCachedCompanionSnapshot(
      db,
      verified.workspaceId,
      { from: `${monthKey(today)}-01`, to: today },
    );

    if (etagMatches(request.headers.get("if-none-match"), etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "no-store",
        },
      });
    }

    return new Response(serialized, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ETag: etag,
        "X-Content-Type-Options": "nosniff",
        "X-Penny-As-Of": snapshot.dataAsOf,
      },
    });
  },
});
