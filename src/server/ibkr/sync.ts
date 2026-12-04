import "server-only";

import { utcDay } from "@/lib/dates";
import { convertToIls } from "@/lib/fx-convert";
import type { DailyRates } from "@/lib/fx-markup";
import { israelToday } from "@/server/lib/date-utils";
import { linkExternalAccount } from "@/server/lib/external-identity";
import { redact } from "@/server/lib/redact";
import { dailyRates } from "@/server/insights/fx-rates";
import type { ScrapeResult, ScrapedSecurity, ScrapedTransaction } from "@/server/scrapers/types";
import { IbkrClient, IbkrError } from "./client";

function chargedInIls(amount: number, currency: string, date: string, rates: DailyRates): number {
  const code = currency.trim().toUpperCase() || "ILS";
  const converted = convertToIls(amount, code, rates, date.slice(0, 10));
  if (converted == null) throw new Error(`No ${code}→ILS rate for ${date.slice(0, 10)}.`);
  return converted;
}

/** IBKR Flex: cash movements become transactions; positions become securities. */
export async function connectIbkr(
  workspaceId: number,
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: typeof fetch = fetch,
  options: { rates?: DailyRates; today?: string } = {},
): Promise<ScrapeResult> {
  const client = new IbkrClient(
    {
      flexToken: credentials.flexToken ?? "",
      queryId: credentials.queryId ?? "",
    },
    fetchImpl,
  );
  try {
    const statement = await client.fetchStatement();
    const linked = linkExternalAccount({
      workspaceId,
      source: "ibkr",
      externalAccountId: credentials.queryId ?? "flex",
      institution: "Interactive Brokers",
      currency: "ILS",
      maskedNumber: "IBKR",
      label: "Interactive Brokers",
      kind: "other",
    });
    const accountNumber = linked.account.number;
    const from = utcDay(startDate);
    const cashRows = statement.cash.filter((cash) => !cash.date || cash.date >= from);
    const rates =
      options.rates ??
      (await dailyRates(
        [...new Set(cashRows.map((cash) => cash.currency))],
        options.today ?? israelToday(),
      ));
    const transactions: ScrapedTransaction[] = cashRows.map((cash, index) => {
      const currency = cash.currency.toUpperCase();
      return {
        type: "normal",
        identifier: `ibkr-cash-${cash.date}-${index}`,
        date: cash.date,
        processedDate: cash.date,
        originalAmount: cash.amount,
        originalCurrency: currency,
        chargedAmount: chargedInIls(cash.amount, currency, cash.date, rates),
        chargedCurrency: "ILS",
        description: cash.description || "IBKR cash movement",
        memo: "Interactive Brokers Flex",
        status: "completed",
      };
    });

    const securities: ScrapedSecurity[] = statement.positions.map((position) => ({
      accountNumber,
      equityNumber: `${position.symbol}-${position.currency}`,
      name: position.description || position.symbol,
      type: "stock",
      currency: position.currency,
      symbol: position.symbol || null,
      quantity: position.quantity,
      value: position.value,
      valueIls: position.currency === "ILS" ? position.value : null,
      costBasis: null,
      details: { assetClass: position.assetClass, price: position.price },
    }));

    return {
      success: true,
      accounts: [{ accountNumber, transactions, balanceOnly: transactions.length === 0 }],
      securities,
      securitiesAccounts: [accountNumber],
    };
  } catch (error) {
    if (error instanceof IbkrError) {
      console.error("[ibkr] failed:", error.message);
      return {
        success: false,
        accounts: [],
        errorMessage: error.message,
        retryable: error.retryable,
      };
    }
    const message = redact(error instanceof Error ? error.message : String(error));
    console.error("[ibkr] failed:", message);
    return { success: false, accounts: [], errorMessage: message };
  }
}
