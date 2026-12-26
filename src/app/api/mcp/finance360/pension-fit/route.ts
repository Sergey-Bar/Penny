import "server-only";

import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { requireV3Database } from "@/server/v3/db";
import { mcpFinanceWorkspaceId, mcpPensionFit } from "@/server/v3/finance360/mcp";
import type { PensionObjective } from "@penny/core/finance360";

export const dynamic = "force-dynamic";

const OBJECTIVES: PensionObjective[] = [
  "fees",
  "return_1m",
  "return_12m",
  "return_36m",
  "return_60m",
  "sharpe",
  "aum",
];

function numberOrNull(raw: string | null): number | null {
  if (!raw || !/^-?\d+(\.\d+)?$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export const GET = handle("mcp/finance360/pension-fit", async (request: Request) => {
  const client = requireV3Database();
  const workspaceId = mcpFinanceWorkspaceId(request);
  const params = new URL(request.url).searchParams;
  const objective = OBJECTIVES.find((value) => value === params.get("objective")) ?? null;
  const risk = params.get("riskCapacity");
  const riskCapacity: "low" | "medium" | "high" | null =
    risk === "low" || risk === "medium" || risk === "high" ? risk : null;
  const answers = {
    horizonYears: numberOrNull(params.get("horizonYears")),
    riskCapacity,
    wrapper: params.get("wrapper")?.slice(0, 60) ?? null,
    kosher: params.get("kosher") === "1" ? true : null,
    objective,
  };
  return NextResponse.json(await mcpPensionFit(client, workspaceId, answers));
});
