import "server-only";

import type { SqlClient } from "@penny/db";
import {
  evaluateWorkspaceRights,
  protectionForWorkspace,
  recommendationsForWorkspace,
  topActions,
  comparePension,
  fitSummary,
} from "./service";
import { listConnections, listEnginePreferenceSummary } from "./mcp-data";
import { israelToday } from "@/lib/dates";
import type { PensionFitAnswers } from "@penny/core/finance360";

export function mcpFinanceWorkspaceId(request: Request): string {
  const raw = request.headers.get("x-workspace-id") ?? process.env.PENNY_WORKSPACE_ID ?? "1";
  return /^\d+$/.test(raw.trim()) ? raw.trim() : "1";
}

export async function mcpSummary(client: SqlClient, workspaceId: string) {
  const rights = await evaluateWorkspaceRights(client, workspaceId, { persist: false });
  const { report } = await protectionForWorkspace(client, workspaceId);
  const recommendations = await recommendationsForWorkspace(client, workspaceId);
  const connections = await listConnections(client, workspaceId).catch(() => []);
  const counts: Record<string, number> = {};
  for (const member of rights) {
    for (const item of member.items) counts[item.status] = (counts[item.status] ?? 0) + 1;
  }
  const gapCount = Object.values(report.members)
    .flat()
    .filter((item) => item.status === "likely_gap").length;
  return {
    asOf: israelToday(),
    members: rights.map((member) => ({ id: member.memberId, name: member.memberName })),
    rightsCounts: counts,
    protection: {
      likelyGaps: gapCount,
      overlaps: report.overlaps.length,
      missingFacts: report.missingFacts.length,
    },
    topActions: topActions(recommendations.filter((item) => item.status === "open")),
    connections: connections.map((connection) => ({
      provider: connection.provider,
      engine: connection.engine,
      status: connection.status,
      lastSuccessAt: connection.lastSuccessAt,
    })),
  };
}

export async function mcpRights(client: SqlClient, workspaceId: string, memberId?: number) {
  const rights = await evaluateWorkspaceRights(client, workspaceId, { memberId, persist: false });
  return {
    asOf: israelToday(),
    note: "Pre-checks with sources, ranges and missing facts; not eligibility determinations.",
    members: rights.map((member) => ({
      memberId: member.memberId,
      memberName: member.memberName,
      items: member.items
        .filter((item) => item.status !== "not_applicable")
        .slice(0, 20)
        .map((item) => ({
          catalogId: item.catalogId,
          status: item.status,
          estimateMin: item.estimateMin,
          estimateMax: item.estimateMax,
          missingFacts: item.missingFacts,
          officialLink: item.officialLink,
          source: item.source,
          checkedDate: item.checkedDate,
          year: item.year,
        })),
    })),
  };
}

export async function mcpProtection(client: SqlClient, workspaceId: string, memberId?: number) {
  const { report } = await protectionForWorkspace(client, workspaceId, { memberId });
  return {
    asOf: israelToday(),
    note: "State, HMO and employer cover is counted before a gap is flagged; not insurance advice.",
    members: Object.fromEntries(
      Object.entries(report.members).map(([id, rows]) => [
        id,
        rows
          .filter((row) => row.status !== "no_gap")
          .map((row) => ({
            type: row.type,
            status: row.status,
            stateCoverApplied: row.stateCoverApplied.map((line) => line.en),
            matchingPolicies: row.matchingPolicies,
          })),
      ]),
    ),
    overlaps: report.overlaps.map((row) => ({
      kind: row.kind,
      memberId: row.memberId,
      policyIds: row.policyIds,
    })),
    missingFacts: report.missingFacts,
  };
}

export async function mcpPensionFit(
  client: SqlClient,
  workspaceId: string,
  answers: PensionFitAnswers,
) {
  const comparison = await comparePension(client, workspaceId, answers);
  return {
    asOf: israelToday(),
    note: "Ordering follows the chosen objective only; compensation is never an input.",
    fit: fitSummary(answers),
    licensed: comparison.licensed,
    linkOnly: comparison.linkOnly,
    mygemelUrl: comparison.mygemelUrl,
    rows: comparison.rows.slice(0, 10).map((row) => ({
      id: row.id,
      wrapper: row.wrapper,
      track: row.track,
      totalFeePct: row.totalFeePct,
      returns: row.returns,
      asOf: row.asOf,
      linkOnly: row.linkOnly,
    })),
    excluded: comparison.excluded.slice(0, 20),
  };
}

export async function mcpConnections(client: SqlClient, workspaceId: string) {
  const connections = await listConnections(client, workspaceId);
  const preferences = await listEnginePreferenceSummary(client, workspaceId);
  return {
    asOf: israelToday(),
    connections: connections.map((connection) => ({
      id: connection.id,
      provider: connection.provider,
      engine: connection.engine,
      authKind: connection.authKind,
      status: connection.status,
      sourceTier: connection.sourceTier,
      scopes: connection.scopes,
      tokenExpiresAt: connection.tokenExpiresAt,
      consentExpiresAt: connection.consentExpiresAt,
      lastSyncAt: connection.lastSyncAt,
      lastSuccessAt: connection.lastSuccessAt,
    })),
    preferences,
  };
}
