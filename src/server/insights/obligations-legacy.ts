import "server-only";
import { getDb } from "../db";
import { listCommitments } from "../db/queries/financial-control";
import { assembleBankObligations } from "./obligations-shared";
import type { Series } from "./recurring";
import type { BankObligation } from "./obligations-types";

export function bankObligationsLegacy(
  ws: number,
  series: Series[],
  from: string,
  to: string,
): BankObligation[] {
  const accounts = getDb()
    .prepare(
      "SELECT DISTINCT account_number AS account,provider FROM transactions WHERE workspace_id=?",
    )
    .all(ws) as { account: string; provider: string }[];
  return assembleBankObligations(accounts, listCommitments(ws), series, from, to);
}
