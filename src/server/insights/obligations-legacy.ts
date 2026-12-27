import "server-only";
import type { SqlClient } from "@penny/db";
import { listCommitments } from "../db/queries/financial-control";
import { assembleBankObligations } from "./obligations-shared";
import type { Series } from "./recurring";
import type { BankObligation } from "./obligations-types";

export async function bankObligationsLegacy(
  client: SqlClient,
  ws: number,
  series: Series[],
  from: string,
  to: string,
): Promise<BankObligation[]> {
  const accounts = await client.all<{ account: string; provider: string }>(
    "SELECT DISTINCT account_number AS account,provider FROM transactions WHERE workspace_id=$1",
    [ws],
  );
  return assembleBankObligations(accounts, listCommitments(ws), series, from, to);
}
