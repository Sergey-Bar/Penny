import "server-only";

import { israelToday } from "@/server/lib/date-utils";
import { utcDay } from "@/lib/dates";
import { convertToIls } from "@/lib/fx-convert";
import type { DailyRates } from "@/lib/fx-markup";
import { linkExternalAccount } from "@/server/lib/external-identity";
import { redact } from "@/server/lib/redact";
import { dailyRates } from "@/server/insights/fx-rates";
import type { ScrapeResult, ScrapedAccount } from "@/server/scrapers/types";
import { PayPalClient, PayPalError, type PayPalTransaction } from "./client";

function chargedInIls(amount: number, currency: string, date: string, rates: DailyRates): number {
  const code = currency.trim().toUpperCase() || "ILS";
  const converted = convertToIls(amount, code, rates, date.slice(0, 10));
  if (converted == null) throw new Error(`No ${code}→ILS rate for ${date.slice(0, 10)}.`);
  return converted;
}

function mapPayPalTransaction(
  txn: PayPalTransaction,
  rates: DailyRates,
): {
  type: "normal";
  identifier: string;
  date: string;
  processedDate: string;
  originalAmount: number;
  originalCurrency: string;
  chargedAmount: number;
  chargedCurrency: string;
  description: string;
  memo: string;
  status: "completed" | "pending";
} {
  const currency = txn.currency.toUpperCase();
  return {
    type: "normal",
    identifier: txn.id,
    date: txn.date,
    processedDate: txn.date,
    originalAmount: txn.amount,
    originalCurrency: currency,
    chargedAmount: chargedInIls(txn.amount, currency, txn.date, rates),
    chargedCurrency: "ILS",
    description: txn.description,
    memo: txn.fee ? `PayPal fee ${txn.fee} ${txn.currency}` : txn.type,
    status: txn.status,
  };
}

export async function connectPayPal(
  workspaceId: number,
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: typeof fetch = fetch,
  options: { rates?: DailyRates; today?: string } = {},
): Promise<ScrapeResult> {
  const client = new PayPalClient(
    { clientId: credentials.clientId ?? "", clientSecret: credentials.clientSecret ?? "" },
    fetchImpl,
  );
  try {
    const today = options.today ?? israelToday();
    const balances = await client.balances();
    const transactions = await client.transactions(utcDay(startDate), israelToday());
    if (balances.length === 0 && transactions.length === 0)
      return {
        success: false,
        accounts: [],
        errorMessage: "PayPal returned no balances or transactions.",
      };

    const rates =
      options.rates ??
      (await dailyRates(
        [
          ...new Set([
            ...transactions.map((txn) => txn.currency.toUpperCase()),
            ...balances.map((balance) => balance.currency.toUpperCase()),
          ]),
        ],
        today,
      ));

    const warnings: string[] = [];
    const accounts = new Map<string, ScrapedAccount>();
    for (const balance of balances) {
      const linked = linkExternalAccount({
        workspaceId,
        source: "paypal",
        externalAccountId: `paypal-${balance.currency}`,
        institution: "PayPal",
        currency: balance.currency,
        maskedNumber: `paypal-${balance.currency}`,
        label: `PayPal ${balance.currency}`,
        kind: "bank",
      });
      const balanceIls =
        balance.currency.toUpperCase() === "ILS"
          ? balance.available
          : convertToIls(balance.available, balance.currency, rates, today);
      if (balanceIls == null) {
        warnings.push(
          `No ${balance.currency.toUpperCase()}→ILS rate for the PayPal ${balance.currency} balance.`,
        );
      }
      accounts.set(balance.currency, {
        accountNumber: linked.account.number,
        balance: balanceIls ?? undefined,
        transactions: [],
      });
    }
    for (const txn of transactions) {
      let account = accounts.get(txn.currency);
      if (!account) {
        const linked = linkExternalAccount({
          workspaceId,
          source: "paypal",
          externalAccountId: `paypal-${txn.currency}`,
          institution: "PayPal",
          currency: txn.currency,
          maskedNumber: `paypal-${txn.currency}`,
          label: `PayPal ${txn.currency}`,
          kind: "bank",
        });
        account = { accountNumber: linked.account.number, transactions: [] };
        accounts.set(txn.currency, account);
      }
      account.transactions.push(mapPayPalTransaction(txn, rates));
    }
    return {
      success: true,
      accounts: [...accounts.values()],
      ...(warnings.length > 0 ? { warning: warnings.join(" ") } : {}),
    };
  } catch (error) {
    if (error instanceof PayPalError) {
      console.error("[paypal] failed:", error.message);
      return {
        success: false,
        accounts: [],
        errorMessage: error.message,
        retryable: error.retryable,
      };
    }
    const message = redact(error instanceof Error ? error.message : String(error));
    console.error("[paypal] failed:", message);
    return { success: false, accounts: [], errorMessage: message };
  }
}
