import "server-only";

import { israelToday } from "@/server/lib/date-utils";
import { utcDay } from "@/lib/dates";
import { convertToIls } from "@/lib/fx-convert";
import type { DailyRates } from "@/lib/fx-markup";
import { dailyRates } from "@/server/insights/fx-rates";
import { linkExternalAccount } from "@/server/lib/external-identity";
import { redact } from "@/server/lib/redact";
import type { ScrapeResult, ScrapedAccount, ScrapedTransaction } from "@/server/scrapers/types";
import {
  FinancyClient,
  FinancyError,
  type FinancyAccount,
  type FinancyTransaction,
} from "./client";

export function mapFinancyTransaction(
  txn: FinancyTransaction,
  rates?: DailyRates,
): ScrapedTransaction {
  const original = txn.currency.toUpperCase();
  const reportedCurrency = (
    txn.chargedCurrency ?? (original === "ILS" ? "ILS" : original)
  ).toUpperCase();
  const reportedAmount = txn.chargedAmount ?? txn.amount;
  // Prefer the issuer's ILS conversion. Without one, convert with the daily close; when even that
  // is missing, keep the real currency so no screen can count foreign units as shekels.
  let chargedAmount = reportedAmount;
  let chargedCurrency = reportedCurrency;
  if (reportedCurrency !== "ILS") {
    const converted = rates
      ? convertToIls(reportedAmount, reportedCurrency, rates, txn.date.slice(0, 10))
      : null;
    if (converted != null) {
      chargedAmount = converted;
      chargedCurrency = "ILS";
    }
  }
  return {
    type: "normal",
    identifier: txn.externalId,
    date: txn.date,
    processedDate: txn.processedDate ?? txn.date,
    originalAmount: txn.amount,
    originalCurrency: original,
    chargedAmount,
    chargedCurrency,
    description: txn.description,
    memo: txn.memo ?? txn.merchant ?? undefined,
    status: txn.status,
    installments:
      txn.installmentNumber != null && txn.installmentTotal != null
        ? { number: txn.installmentNumber, total: txn.installmentTotal }
        : undefined,
  };
}

export function mapFinancyAccounts(accounts: FinancyAccount[]): {
  externalAccountId: string;
  accountNumber: string;
  currency: string;
  balance?: number;
}[] {
  return accounts.map((account) => ({
    externalAccountId: account.externalAccountId,
    accountNumber: account.maskedNumber || account.externalAccountId,
    currency: account.currency,
    balance: account.balance ?? undefined,
  }));
}

/**
 * Read connections → accounts → transactions and shape the answer like a scrape. Accounts are
 * resolved through the external-identity link, so a repeat sync updates the same local account.
 */
export async function connectFinancy(
  workspaceId: number,
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: typeof fetch = fetch,
): Promise<ScrapeResult> {
  const client = new FinancyClient(
    {
      clientId: credentials.clientId ?? "",
      clientSecret: credentials.clientSecret ?? "",
      baseUrl: credentials.baseUrl,
    },
    fetchImpl,
  );
  try {
    const connections = await client.listConnections();
    if (connections.length === 0)
      return {
        success: false,
        accounts: [],
        errorMessage: "No Financy connections. Connect a bank in Financy first.",
      };
    const healthy = connections.filter((connection) => connection.status === "active");
    if (healthy.length === 0)
      return {
        success: false,
        accounts: [],
        errorMessage: "A Financy connection expired or was revoked. Reconnect it in Financy.",
      };

    const accounts = await client.listAccounts();
    if (accounts.length === 0)
      return { success: false, accounts: [], errorMessage: "Financy returned no accounts." };

    const from = utcDay(startDate);
    const to = israelToday();
    const rawByAccount = new Map<string, FinancyTransaction[]>();
    const currencies = new Set<string>();
    for (const account of accounts) {
      currencies.add(account.currency.toUpperCase());
      const transactions = await client.listTransactions({
        from,
        to,
        accountId: account.externalAccountId,
        connectionId: account.connectionId,
      });
      const own = transactions.filter((txn) => txn.externalAccountId === account.externalAccountId);
      for (const txn of own) {
        currencies.add(txn.currency.toUpperCase());
        if (txn.chargedCurrency) currencies.add(txn.chargedCurrency.toUpperCase());
      }
      rawByAccount.set(account.externalAccountId, own);
    }
    const rates = await dailyRates([...currencies], to);
    const warnings: string[] = [];
    const scraped: ScrapedAccount[] = [];
    for (const account of accounts) {
      const linked = await linkExternalAccount({
        workspaceId,
        source: "financy",
        externalAccountId: account.externalAccountId,
        connectionId: account.connectionId,
        institution: account.institution,
        currency: account.currency,
        maskedNumber: account.maskedNumber,
        label: account.label,
        kind: account.kind,
      });
      const code = account.currency.toUpperCase();
      const balance =
        account.balance == null
          ? undefined
          : (convertToIls(account.balance, code, rates, to) ?? undefined);
      if (account.balance != null && balance == null) {
        warnings.push(`No ${code}→ILS rate for the ${account.label} balance.`);
      }
      scraped.push({
        accountNumber: linked.account.number,
        balance,
        transactions: (rawByAccount.get(account.externalAccountId) ?? []).map((txn) =>
          mapFinancyTransaction(txn, rates),
        ),
      });
    }

    const total = scraped.reduce((sum, account) => sum + account.transactions.length, 0);
    console.log(`[financy] success: ${scraped.length} account(s), ${total} transaction(s)`);
    return {
      success: true,
      accounts: scraped,
      ...(warnings.length > 0 ? { warning: warnings.join(" ") } : {}),
    };
  } catch (error) {
    if (error instanceof FinancyError) {
      console.error("[financy] failed:", error.message);
      return {
        success: false,
        accounts: [],
        errorMessage: error.message,
        retryable: error.retryable,
      };
    }
    const message = redact(error instanceof Error ? error.message : String(error));
    console.error("[financy] failed:", message);
    return { success: false, accounts: [], errorMessage: message };
  }
}
