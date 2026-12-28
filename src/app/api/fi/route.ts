import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getMonthlyAverages, getPersonalInflation } from "@/server/db/queries/fi";
import { getAssetsPayload } from "@/server/markets/portfolio";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { viewerExcludedAccounts } from "@/server/lib/account-privacy";
import type { AssetType, FiPayload } from "@/lib/types";

/** Holdings whose losses offset capital gains. */
const TAXABLE: AssetType[] = ["stock", "fund", "bond", "crypto", "metal", "other"];

export const dynamic = "force-dynamic";

export const GET = handle("fi", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const hidden = (await viewerExcludedAccounts(request, workspaceId)).hidden;
  const assets = await getAssetsPayload(workspaceId);
  const [averages, inflation] = await Promise.all([
    getMonthlyAverages(workspaceId, undefined, hidden),
    getPersonalInflation(workspaceId, undefined, hidden),
  ]);
  const payload: FiPayload = {
    ...averages,
    netWorth: assets.totals.netWorth,
    liquidNetWorth: assets.totals.liquidNetWorth,
    hasAssets: assets.assets.length > 0,
    cashReserve: assets.assets
      .filter((a) => a.type === "cash" || a.type === "deposit")
      .reduce((s, a) => s + (a.valueIls ?? 0), 0),
    taxableLosses: assets.assets
      .filter((a) => !a.isLiability && TAXABLE.includes(a.type) && (a.gainIls ?? 0) < 0)
      .reduce((s, a) => s - a.gainIls!, 0),
    deferredTax: assets.totals.deferredTax,
    inflation,
  };
  return NextResponse.json(payload);
});
