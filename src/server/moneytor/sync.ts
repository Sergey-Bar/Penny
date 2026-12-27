import "server-only";

import { israelToday } from "@/server/lib/date-utils";
import { utcDay } from "@/lib/dates";
import { convertToIls, normalizeCharge } from "@/lib/fx-convert";
import type { DailyRates } from "@/lib/fx-markup";
import { linkExternalAccount } from "@/server/lib/external-identity";
import { redact } from "@/server/lib/redact";
import { dailyRates } from "@/server/insights/fx-rates";
import type { ScrapeResult, ScrapedAccount, ScrapedTransaction } from "@/server/scrapers/types";
import {
  MoneytorClient,
  MoneytorError,
  type MoneytorAsset,
  type MoneytorTransaction,
} from "./client";

function mapMoneytorTransaction(txn: MoneytorTransaction, rates: DailyRates): ScrapedTransaction {
  const currency = txn.currency.toUpperCase();
  const chargedCurrency = (txn.chargedCurrency ?? currency).toUpperCase();
  const chargedAmount = txn.chargedAmount ?? txn.amount;
  const charge = normalizeCharge(chargedAmount, chargedCurrency, rates, txn.date.slice(0, 10));
  return {
    type: "normal",
    identifier: txn.id,
    date: txn.date,
    processedDate: txn.date,
    originalAmount: txn.amount,
    originalCurrency: currency,
    chargedAmount: charge.chargedAmount,
    chargedCurrency: charge.chargedCurrency,
    description: txn.description,
    memo: txn.memo ?? undefined,
    status: txn.status,
  };
}

function accountKind(asset: MoneytorAsset): "bank" | "card" | "other" {
  if (/bank|checking|savings|current/.test(asset.kind)) return "bank";
  if (/card|credit/.test(asset.kind)) return "card";
  return "other";
}

export async function connectMoneytor(
  workspaceId: number,
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: typeof fetch = fetch,
  options: { rates?: DailyRates; today?: string } = {},
): Promise<ScrapeResult> {
  const client = new MoneytorClient(
    { token: credentials.apiToken ?? "", baseUrl: credentials.baseUrl },
    fetchImpl,
  );
  try {
    const today = options.today ?? israelToday();
    const assets = await client.assets();
    if (assets.length === 0)
      return { success: false, accounts: [], errorMessage: "Moneytor returned no assets." };

    const accounts = new Map<string, { number: string; transactions: ScrapedTransaction[] }>();
    const heldForReview: string[] = [];
    for (const asset of assets) {
      const linked = await linkExternalAccount({
        workspaceId,
        source: "moneytor",
        externalAccountId: asset.id,
        connectionId: asset.connectionId,
        institution: "Moneytor",
        currency: asset.currency,
        label: asset.name,
        kind: accountKind(asset),
      });
      const kind = accountKind(asset);
      // A pension, study fund or other non-bank asset is not cash. Keep its transactions under the
      // linked account, but never write its value to the cash balance; the household can add it as
      // an asset after review.
      if (kind === "other") heldForReview.push(`${asset.name} (${asset.currency})`);
      accounts.set(asset.id, {
        number: linked.account.number,
        transactions: [],
      });
    }

    const { transactions, truncated } = await client.allTransactions({
      from: utcDay(startDate),
      to: israelToday(),
    });
    const balanceCurrencies = assets
      .filter((asset) => accountKind(asset) !== "other")
      .map((asset) => asset.currency.toUpperCase());
    const rates =
      options.rates ??
      (await dailyRates(
        [
          ...new Set([
            ...transactions.map((txn) => (txn.chargedCurrency ?? txn.currency).toUpperCase()),
            ...balanceCurrencies,
          ]),
        ],
        today,
      ));
    const warnings: string[] = [];
    for (const txn of transactions) {
      const account = accounts.get(txn.assetId);
      if (account) {
        const mapped = mapMoneytorTransaction(txn, rates);
        if (mapped.chargedCurrency !== "ILS") {
          warnings.push(
            `No ${mapped.chargedCurrency}→ILS rate for ${txn.date.slice(0, 10)}; kept ${mapped.chargedCurrency}.`,
          );
        }
        account.transactions.push(mapped);
      }
    }

    const scraped: ScrapedAccount[] = assets.map((asset) => {
      const account = accounts.get(asset.id)!;
      const kind = accountKind(asset);
      let balance: number | undefined;
      if (kind !== "other") {
        const code = asset.currency.toUpperCase();
        balance =
          code === "ILS"
            ? asset.value
            : (convertToIls(asset.value, code, rates, today) ?? undefined);
        if (balance == null) {
          warnings.push(`No ${code}→ILS rate for the ${asset.name} balance.`);
        }
      }
      return {
        accountNumber: account.number,
        balance,
        transactions: account.transactions,
      };
    });
    const total = scraped.reduce((sum, account) => sum + account.transactions.length, 0);
    console.log(`[moneytor] success: ${scraped.length} asset(s), ${total} transaction(s)`);
    if (truncated)
      warnings.push("Moneytor history was truncated at the page limit; run the sync again later.");
    if (heldForReview.length > 0) {
      warnings.push(
        `${heldForReview.length} non-bank Moneytor asset(s) were not added to cash and need review: ${heldForReview.join(", ")}.`,
      );
    }
    return {
      success: true,
      accounts: scraped,
      ...(warnings.length > 0 ? { warning: warnings.join(" ") } : {}),
    };
  } catch (error) {
    if (error instanceof MoneytorError) {
      console.error("[moneytor] failed:", error.message);
      return {
        success: false,
        accounts: [],
        errorMessage: error.message,
        retryable: error.retryable,
      };
    }
    const message = redact(error instanceof Error ? error.message : String(error));
    console.error("[moneytor] failed:", message);
    return { success: false, accounts: [], errorMessage: message };
  }
}
