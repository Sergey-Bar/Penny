import "server-only";

import {
  importPensionReportData,
  listPensionReportsData,
  type PensionReportImportResult,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import {
  reportAssetKey,
  reportAssetName,
  reportAssetType,
  reportDetails,
  type PensionReport,
} from "@/lib/pension-report";

export interface PensionImportResult {
  /** Products in the report. */
  products: number;
  created: number;
  updated: number;
  /** Insurance policies in the report, whether new or refreshed. */
  policies: number;
  policiesCreated: number;
  reportId: number;
}

export interface PensionReportRecord {
  id: number;
  asOf: string;
  member: string;
  source: string;
  fileName: string | null;
  issuedAt: string | null;
  totalSavings: number;
  products: number;
  importedAt: string;
}

/**
 * Imports an extracted pension report: products become assets with a value snapshot on the report
 * date, the insurance in it becomes policies, and the report header is kept in pension_reports.
 * Running it again updates the same rows (assets are matched by the marker in their note), never
 * duplicates them. What the user changed themselves — the asset's name, a policy's match text,
 * notes, agent or paying account — is left alone.
 */
export async function importPensionReport(
  workspaceId: number,
  report: PensionReport,
): Promise<PensionImportResult> {
  const result: PensionReportImportResult = await importPensionReportData(
    requireV3Database(),
    String(workspaceId),
    {
      asOf: report.asOf,
      member: report.member,
      source: report.source,
      fileName: report.file,
      issuedAt: report.issuedAt,
      totalSavings: report.totalSavings,
      summary: { ...report.summary, agent: report.agent },
      products: report.products.map((p) => ({
        assetKey: reportAssetKey(p),
        name: reportAssetName(p),
        type: reportAssetType(p),
        balance: p.balance,
        feeDeposit: p.feeDeposit,
        feeBalance: p.feeBalance,
        regularDeposit: p.regularDeposit,
        details: reportDetails(p, report.asOf, report.member, null),
      })),
      insurance: report.insurance.map((ins) => ({
        name: ins.name,
        kind: ins.kind,
        provider: ins.provider,
        policyNumber: ins.policyNumber,
        premium: ins.premium,
        startDate: ins.startDate,
        matchPattern: ins.matchPattern,
        coverage: ins.coverage,
        notes: ins.notes,
        agentName: report.agent?.name ?? null,
        agentPhone: report.agent?.phone ?? null,
      })),
    },
  );

  return {
    products: result.products,
    created: result.created,
    updated: result.updated,
    policies: result.policies,
    policiesCreated: result.policiesCreated,
    reportId: result.reportId,
  };
}

/** The last imports, newest first, for the settings page. */
export async function listPensionReports(
  workspaceId: number,
  limit = 6,
): Promise<PensionReportRecord[]> {
  return listPensionReportsData(requireV3Database(), String(workspaceId), limit);
}
