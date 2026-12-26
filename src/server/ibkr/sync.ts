import "server-only";

import { utcDay } from "@/lib/dates";
import { convertToIls, normalizeCharge } from "@/lib/fx-convert";
import type { DailyRates } from "@/lib/fx-markup";
import { israelToday } from "@/server/lib/date-utils";
import { linkExternalAccount } from "@/server/lib/external-identity";
import { redact } from "@/server/lib/redact";
import { dailyRates } from "@/server/insights/fx-rates";
import type { ScrapeResult, ScrapedSecurity, ScrapedTransaction } from "@/server/scrapers/types";
import { IbkrClient, IbkrError } from "./client";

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
    const from = utcDay(startDate);
    const cashRows = statement.cash.filter((cash) => !cash.date || cash.date >= from);
    const positionCurrencies = statement.positions
      .map((position) => position.currency.trim().toUpperCase())
      .filter(Boolean);
    const cashCurrencies = cashRows
      .map((cash) => cash.currency.trim().toUpperCase())
      .filter(Boolean);
    // The Flex statement does not name the account's base currency; infer it instead of forcing ILS.
    const currencyCounts = new Map<string, number>();
    for (const code of [...positionCurrencies, ...cashCurrencies]) {
      currencyCounts.set(code, (currencyCounts.get(code) ?? 0) + 1);
    }
    const accountCurrency =
      [...currencyCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "ILS";
    const linked = await linkExternalAccount({
      workspaceId,
      source: "ibkr",
      externalAccountId: credentials.queryId ?? "flex",
      institution: "Interactive Brokers",
      currency: accountCurrency,
      maskedNumber: "IBKR",
      label: "Interactive Brokers",
      kind: "other",
    });
    const accountNumber = linked.account.number;
    const today = options.today ?? israelToday();
    const rates =
      options.rates ??
      (await dailyRates([...new Set([...cashCurrencies, ...positionCurrencies])], today));
    const warnings: string[] = [];
    const transactions: ScrapedTransaction[] = cashRows.map((cash, index) => {
      const currency = cash.currency.toUpperCase();
      const charge = normalizeCharge(cash.amount, currency, rates, cash.date.slice(0, 10));
      if (charge.missingRate) {
        warnings.push(`No ${currency}→ILS rate for ${cash.date.slice(0, 10)}; kept ${currency}.`);
      }
      return {
        type: "normal",
        identifier: `ibkr-cash-${cash.date}-${index}`,
        date: cash.date,
        processedDate: cash.date,
        originalAmount: cash.amount,
        originalCurrency: currency,
        chargedAmount: charge.chargedAmount,
        chargedCurrency: charge.chargedCurrency,
        description: cash.description || "IBKR cash movement",
        memo: "Interactive Brokers Flex",
        status: "completed",
      };
    });

    const securities: ScrapedSecurity[] = statement.positions.map((position) => {
      const code = position.currency.trim().toUpperCase() || "ILS";
      return {
        accountNumber,
        equityNumber: `${position.symbol}-${code}`,
        name: position.description || position.symbol,
        type: "stock",
        currency: code,
        symbol: position.symbol || null,
        quantity: position.quantity,
        value: position.value,
        // A foreign position needs an ILS value for net worth; a missing rate stays null, never 0.
        valueIls:
          code === "ILS" ? position.value : convertToIls(position.value, code, rates, today),
        costBasis: null,
        details: { assetClass: position.assetClass, price: position.price },
      };
    });

    return {
      success: true,
      accounts: [{ accountNumber, transactions, balanceOnly: transactions.length === 0 }],
      securities,
      securitiesAccounts: [accountNumber],
      ...(warnings.length > 0 ? { warning: warnings.join(" ") } : {}),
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
