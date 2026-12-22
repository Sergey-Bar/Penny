import "server-only";

import { redact } from "@/server/lib/redact";
import type { ScrapeResult } from "@/server/scrapers/types";
import { RiseUpClient, RiseUpError, type RiseUpTransaction } from "./client";
import { israelMonth, mapRiseUpTransactions, riseupMonthsBetween } from "./map";

const MAX_MONTHS = 12;

/**
 * Read transactions from RiseUp's official Exposed API with the household's own PAT. Each call
 * covers one cashflow month; history is capped at the 12 most recent months to stay well inside
 * RiseUp's 60/minute and 1000/day limits. The token is read-only and never logged.
 */
export async function connectRiseUp(
  _workspaceId: number,
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: typeof fetch = fetch,
): Promise<ScrapeResult> {
  let client: RiseUpClient | null = null;
  try {
    const apiToken = (credentials.apiToken ?? credentials.token ?? "").trim();
    if (!apiToken) {
      return {
        success: false,
        accounts: [],
        errorMessage:
          "A RiseUp personal access token is required. Create one at input.riseup.co.il/developer/tokens with the budget:read scope.",
      };
    }
    client = new RiseUpClient({ apiToken, baseUrl: credentials.baseUrl }, fetchImpl);
    const allMonths = riseupMonthsBetween(startDate, new Date(), 120);
    const months = allMonths.slice(-MAX_MONTHS);
    const warnings: string[] = [];
    if (allMonths.length > months.length) {
      const oldest = months[0] ?? israelMonth(new Date());
      warnings.push(
        `RiseUp history was limited to the ${MAX_MONTHS} most recent months (since ${oldest}).`,
      );
    }
    const transactions: RiseUpTransaction[] = [];
    for (const month of months) {
      const page = await client.transactions({ cashflowMonth: month });
      transactions.push(...page.transactions);
    }
    const mapped = mapRiseUpTransactions(transactions);
    if (mapped.skipped > 0) {
      warnings.push(
        `${mapped.skipped} RiseUp row(s) without a stable id or usable date were skipped.`,
      );
    }
    if (mapped.total === 0) {
      warnings.push("RiseUp returned no transactions for the selected period.");
    }
    const result: ScrapeResult = {
      success: true,
      accounts: mapped.accounts,
      warning: warnings.length > 0 ? warnings.join(" ") : undefined,
    };
    const ref = client.tokenRef;
    console.log(
      `[riseup] success: ${mapped.accounts.length} account(s), ${mapped.total - mapped.skipped} transaction(s)${ref ? ` (token ref ${ref})` : ""}`,
    );
    return result;
  } catch (error) {
    if (error instanceof RiseUpError) {
      const ref = error.tokenRef ?? client?.tokenRef ?? undefined;
      const message = `${error.message}${ref ? ` (RiseUp token ref ${ref})` : ""}`;
      console.error(`[riseup] failed: ${error.code}${error.status ? ` HTTP ${error.status}` : ""}`);
      return {
        success: false,
        accounts: [],
        errorMessage: message,
        retryable: error.retryable,
      };
    }
    const message = redact(error instanceof Error ? error.message : String(error));
    console.error("[riseup] failed:", message);
    return { success: false, accounts: [], errorMessage: message };
  }
}
