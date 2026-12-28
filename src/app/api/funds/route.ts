import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { loadFunds } from "@/server/markets/funds";
import { searchFunds } from "@/lib/funds";
import { demoBlockedResponse, demoWorkspaceBlockedResponse } from "@/server/demo/guard";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { requireV3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

/** ?source=gemel|pension&q=… — funds whose name holds every word, from the latest public report. */
export const GET = handle("funds", async (request: Request) => {
  // The fund list comes from the Finance Ministry's site; the demo does not fetch it.
  const blocked = demoBlockedResponse();
  if (blocked) return blocked;
  const demoBlocked = demoWorkspaceBlockedResponse(getWorkspaceIdFromRequest(request));
  if (demoBlocked) return demoBlocked;

  const params = new URL(request.url).searchParams;
  const source = params.get("source");
  if (source !== "gemel" && source !== "pension")
    return NextResponse.json({ error: "source must be gemel or pension" }, { status: 400 });
  const q = (params.get("q") ?? "").slice(0, 80);
  return NextResponse.json({ funds: searchFunds(await loadFunds(requireV3Database(), source), q) });
});
