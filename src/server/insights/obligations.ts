import "server-only";
import { listCommitmentsPg, listTransactionAccountProviders } from "@penny/db";
import { requireV3Database, v3Database } from "@/server/v3/db";
import { bankObligations as bankObligationsLegacy } from "./obligations-legacy";
import type { Commitment } from "@/lib/financial-control";
import type { Series } from "./recurring";
import { assembleBankObligations } from "./obligations-shared";
import type { BankObligation } from "./obligations-types";

export type { BankObligation };

/** One source for direct bank obligations used by both available cash and the forecast. */
export async function bankObligations(
  ws: number,
  series: Series[],
  from: string,
  to: string,
): Promise<BankObligation[]> {
  if (!v3Database()) return bankObligationsLegacy(ws, series, from, to);
  const db = requireV3Database();
  const [accountRows, commitmentRows] = await Promise.all([
    listTransactionAccountProviders(db, String(ws)),
    listCommitmentsPg(db, String(ws)),
  ]);
  const commitments: Commitment[] = commitmentRows.map((c) => ({
    ...c,
    cadence: c.cadence as Commitment["cadence"],
    source: c.source as Commitment["source"],
    status: c.status as Commitment["status"],
  }));
  return assembleBankObligations(accountRows, commitments, series, from, to);
}
