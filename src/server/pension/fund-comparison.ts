import type { SqlClient } from "@penny/db";
import { listPensionSnapshots, type PensionSnapshotRow } from "@penny/db";
import {
  compareFunds,
  MYGEMEL_URL,
  type FundInput,
  type PensionComparisonRow,
  type PensionFitAnswers,
} from "@penny/core/finance360";

export interface FundComparisonResult {
  licensed: boolean;
  linkOnly: boolean;
  mygemelUrl: string;
  rows: PensionComparisonRow[];
  excluded: { id: string; reasonKey: string }[];
}

/** Abstraction over the fund data source: licensed snapshots or the safe link-only fallback. */
export interface FundComparisonProvider {
  readonly source: "licensed_snapshot" | "link_only";
  compare(answers: PensionFitAnswers): Promise<FundComparisonResult>;
}

function fundInputsFromSnapshots(rows: PensionSnapshotRow[]): FundInput[] {
  const byFund = new Map<string, FundInput>();
  for (const row of rows) {
    const key = `${row.fundId}|${row.track}|${row.wrapper}`;
    const existing =
      byFund.get(key) ??
      ({
        id: row.fundId,
        manager: row.manager,
        wrapper: row.wrapper,
        track: row.track,
        trackFamily: row.trackFamily,
        returns: {},
        feeStructure: row.feeStructure as FundInput["feeStructure"],
        sharpe: row.sharpe,
        aum: row.aum,
        risk: row.risk,
        liquidity: row.liquidity,
        taxEvent: row.taxEvent,
        source: row.source,
        period: row.asOf,
        attribution: row.attribution,
        asOf: row.asOf,
        licence: row.licenceReference,
      } as FundInput);
    const period = String(row.periodMonths) as "1" | "12" | "36" | "60";
    existing.returns = {
      ...(existing.returns ?? {}),
      [period]: row.returnNet ?? row.returnGross ?? null,
    };
    byFund.set(key, existing);
  }
  return [...byFund.values()];
}

/** Link-only provider: no licensed feed, no fake fee rows, outbound mygemel link with attribution. */
export function linkOnlyFundComparison(): FundComparisonProvider {
  return {
    source: "link_only",
    async compare(answers) {
      const result = compareFunds([], answers, { licensed: false });
      return {
        licensed: false,
        linkOnly: true,
        mygemelUrl: MYGEMEL_URL,
        rows: result.rows,
        excluded: result.excluded,
      };
    },
  };
}

/** Licensed provider over dated snapshots that all carry a licence reference and attribution. */
export function licensedFundComparison(rows: PensionSnapshotRow[]): FundComparisonProvider {
  const licensed =
    rows.length > 0 &&
    rows.every(
      (row) => Boolean(row.licenceReference) && Boolean(row.source) && Boolean(row.attribution),
    );
  if (!licensed) return linkOnlyFundComparison();
  return {
    source: "licensed_snapshot",
    async compare(answers) {
      const result = compareFunds(fundInputsFromSnapshots(rows), answers, { licensed: true });
      return {
        licensed: true,
        linkOnly: false,
        mygemelUrl: MYGEMEL_URL,
        rows: result.rows,
        excluded: result.excluded,
      };
    },
  };
}

/** Loads the dated snapshots for the workspace and picks the licensed or link-only provider. */
export async function createFundComparisonProvider(
  client: SqlClient,
  workspaceId: string,
): Promise<FundComparisonProvider> {
  const rows = await listPensionSnapshots(client, workspaceId).catch(() => []);
  return licensedFundComparison(rows);
}

export { fundInputsFromSnapshots };
