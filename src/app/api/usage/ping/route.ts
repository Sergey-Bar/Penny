import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { recordUsageActivity } from "@/server/usage/stats";

export const dynamic = "force-dynamic";

/** One heartbeat per install per UTC day. Off or unavailable is not a client error. */
export const POST = handle("usage/ping", async () => {
  await recordUsageActivity();
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
});
