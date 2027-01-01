import "server-only";

import {
  EXTERNAL_BANK,
  addDays,
  monthDay,
  projectAccounts,
  type AccountEventInput,
  type BalanceForecastPayload,
  type CardBankLink,
} from "@/lib/balance-forecast";
import { BANK_PROVIDERS } from "@/lib/types";
import { matchPaidBills } from "@/lib/cash-ahead";
import {
  getWorkspaceSetting,
  listAccountBalancesPg,
  listFirstTransactionDays,
  listIncomeByAccountMonths,
  listOutgoingTransfersOn,
  listSpendByAccountSince,
  listTransactionCardAccounts,
  listTransferDescriptionsSince,
  setWorkspaceSetting,
  type SqlClient,
} from "@penny/db";
import { requireV3Database, v3Database } from "@/server/v3/db";
import * as legacy from "./accounts-forecast-legacy";
import { israelDay, israelToday, monthKey } from "@/server/lib/date-utils";
import { isBankProvider } from "@/server/lib/transfers";
import { isCardProvider } from "@/server/lib/card-providers";
import { averagingMonths } from "./anomalies";
import { cardRef, loadInsights } from "./data";
import { forecastCards } from "./forecast";
import { bankObligations } from "./obligations";
import { getPlanPg, cashReservePg, plannedPaymentsForForecastPg } from "./pg";

const MAPPING_KEY = "forecast_card_banks";
const WINDOW_DAYS = 90;
const BANKS = BANK_PROVIDERS.filter((b) => b.kind === "bank").map((b) => b.id);

interface BankAccount {
  account: string;
  provider: string;
  name: string;
  balance: number;
  balanceDate: string | null;
}

interface CardAccount {
  ref: string;
  number: string;
  account: string;
  provider: string;
  name: string;
}

const providerName = (id: string) => BANK_PROVIDERS.find((p) => p.id === id)?.name ?? id;
const last4 = (account: string) => (account.length > 4 ? account.slice(-4) : account);
const bankName = (provider: string, account: string) =>
  `${providerName(provider)} · ${last4(account)}`;
const cardName = (provider: string, account: string) =>
  `${providerName(provider)} · ${last4(account)}`;

/** Card brand words that identify the card in a bank's debit description. */
const CARD_PATTERNS: Record<string, RegExp> = {
  isracard: /ישראכרט|ישרא\s?כארד|\bISRACARD\b/i,
  cal: /כ[\s.\-־]?א[\s.\-־]?ל|\bCAL\b/i,
  max: /מקסימום|מקס|\bMAX\b/i,
  amex: /אמריקן\s*אקספרס|\bAMEX\b|\bAMERICAN\s+EXPRESS\b/i,
};
const ANY_CARD_PAYMENT =
  /ויזה|ישראכרט|ישרא[\s־-]?כארד|כ[\s.\-־]?א[\s.\-־]?ל|מקסימום|מאסטרקארד|אמריקן\s*אקספרס|דיינרס|תשלום\s*אשראי|כרטיס\s*אשראי|חיוב\s*כרטיס|חיוב\s*לכרטיס|\bISRACARD\b|\bVISA\b|\bMASTERCARD\b|\bCAL\b|\bMAX\b|\bDINERS\b|\bAMEX\b/i;

/** The bank accounts money actually moves through: synced balances of bank providers. */
async function bankAccounts(db: SqlClient, workspaceId: number): Promise<BankAccount[]> {
  const rows = await listAccountBalancesPg(db, String(workspaceId));
  return rows
    .filter((b) => isBankProvider(b.provider))
    .map((b) => ({
      account: b.accountNumber,
      provider: b.provider,
      name: bankName(b.provider, b.accountNumber),
      balance: b.balance,
      balanceDate: b.updatedAt ? String(b.updatedAt).slice(0, 10) : null,
    }))
    .sort((a, b) => b.balance - a.balance || a.account.localeCompare(b.account));
}

/** Card accounts seen in transactions, with the provider that issued them. */
async function cardAccounts(db: SqlClient, workspaceId: number): Promise<CardAccount[]> {
  const rows = (await listTransactionCardAccounts(db, String(workspaceId))).filter((r) =>
    isCardProvider(r.provider),
  );
  return rows.map(({ number, provider, id, login, label }) => {
    const unique = rows.filter((r) => r.number === number).length === 1;
    const ref = cardRef(number, provider, id, login);
    return {
      ref,
      number,
      provider,
      account: unique ? number : ref,
      name: [cardName(provider, number), unique ? null : label].filter(Boolean).join(" · "),
    };
  });
}

function savedBank(card: CardAccount, saved: Record<string, string>) {
  if (Object.hasOwn(saved, card.ref)) return saved[card.ref];
  // Old versions stored bank numbers against unique card numbers, never an external choice.
  if (
    card.account === card.number &&
    Object.hasOwn(saved, card.number) &&
    saved[card.number] !== EXTERNAL_BANK
  )
    return saved[card.number];
  return null;
}

/** User-chosen card→bank links, ignoring entries whose bank no longer exists. */
async function savedMapping(
  db: SqlClient,
  workspaceId: number,
  banks: Set<string>,
): Promise<Record<string, string>> {
  try {
    const raw = JSON.parse(
      (await getWorkspaceSetting(db, String(workspaceId), MAPPING_KEY)) ?? "{}",
    ) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(raw).filter(
        ([, v]) => typeof v === "string" && (v === EXTERNAL_BANK || banks.has(v)),
      ),
    ) as Record<string, string>;
  } catch {
    return {};
  }
}

// Both projections must remove external bills before matching today's bank transfers.
// Keep the original series key for unique cards, but split collisions before grouping rows.
export async function loadBankInsights(
  workspaceId: number,
  today: string,
  billingDay: number,
  excludeAccounts: string[] = [],
) {
  if (!v3Database()) return legacy.loadBankInsights(workspaceId, today, billingDay);
  const db = requireV3Database();
  const cards = await cardAccounts(db, workspaceId);
  const external = await savedMapping(db, workspaceId, new Set());
  const connected = new Map(
    cards.filter((c) => savedBank(c, external) !== EXTERNAL_BANK).map((c) => [c.ref, c.account]),
  );
  const insights = await loadInsights(workspaceId, today, billingDay, excludeAccounts, connected);
  return { cards, insights };
}

export async function saveCardBankMapping(
  workspaceId: number,
  card: string,
  bank: string | null,
): Promise<boolean> {
  if (!v3Database()) return legacy.saveCardBankMapping(workspaceId, card, bank);
  const db = requireV3Database();
  const accounts = await bankAccounts(db, workspaceId);
  if (
    bank !== null &&
    bank !== EXTERNAL_BANK &&
    accounts.filter((b) => b.account === bank).length !== 1
  )
    return false;
  const banks = new Set(accounts.map((b) => b.account));
  const matches = (await cardAccounts(db, workspaceId)).filter(
    (c) => c.ref === card || c.number === card,
  );
  if (matches.length !== 1) return false;
  const target = matches[0];
  const next = await savedMapping(db, workspaceId, banks);
  delete next[target.number];
  if (bank === null) delete next[target.ref];
  else next[target.ref] = bank;
  await setWorkspaceSetting(db, String(workspaceId), MAPPING_KEY, JSON.stringify(next));
  return true;
}

/**
 * Which bank pays each card's statement. A saved link wins; otherwise we look for the bank's
 * card-payment transfers that name the card brand. That is a guess, so it is marked inferred.
 */
async function cardBankLinks(
  db: SqlClient,
  workspaceId: number,
  banks: BankAccount[],
  cards: CardAccount[],
  primary: BankAccount | null,
): Promise<CardBankLink[]> {
  const saved = await savedMapping(db, workspaceId, new Set(banks.map((b) => b.account)));
  const since = addDays(israelToday(), -180);
  const transfers = await listTransferDescriptionsSince(db, String(workspaceId), since);
  const bankSet = new Set(banks.map((b) => b.account));
  const own = transfers.filter((t) => bankSet.has(t.account));

  const counts = new Map<string, Map<string, number>>();
  for (const card of cards) {
    const pattern = CARD_PATTERNS[card.provider] ?? ANY_CARD_PAYMENT;
    const perBank = new Map<string, number>();
    for (const t of own) {
      if (!pattern.test(t.description)) continue;
      perBank.set(t.account, (perBank.get(t.account) ?? 0) + 1);
    }
    counts.set(card.account, perBank);
  }
  // A lone card also claims generic card-payment transfers, which name no brand.
  if (cards.length === 1) {
    const perBank = counts.get(cards[0].account)!;
    for (const t of own) {
      if (ANY_CARD_PAYMENT.test(t.description))
        perBank.set(t.account, (perBank.get(t.account) ?? 0) + 1);
    }
  }

  return cards.map((card) => {
    const link = { card: card.account, cardRef: card.ref, cardName: card.name };
    const chosen = savedBank(card, saved);
    if (chosen) return { ...link, bank: chosen, inferred: false };
    const perBank = counts.get(card.account) ?? new Map<string, number>();
    const [best] = [...perBank.entries()].sort((a, b) => b[1] - a[1]);
    const bank = best?.[0] ?? primary?.account ?? banks[0]?.account ?? "";
    return { ...link, bank, inferred: true };
  });
}

/** Average monthly income that lands directly in each bank account, from the last 3 complete months. */
async function incomeByAccount(
  db: SqlClient,
  workspaceId: number,
  today: string,
  banks: BankAccount[],
): Promise<Map<string, number>> {
  const from = `${monthKey(today, -3)}-01`;
  const to = `${today.slice(0, 7)}-01`;
  const [rows, firstDaysRaw] = await Promise.all([
    listIncomeByAccountMonths(db, String(workspaceId), from, to),
    listFirstTransactionDays(db, String(workspaceId)),
  ]);
  // Each account's first synced day: months before it, or cut by it, are not history to average over.
  const firstDays = new Map(
    Object.entries(firstDaysRaw).map(([account, first]) => [account, israelDay(first)]),
  );
  const prior = [-1, -2, -3].map((s) => monthKey(today, s));
  const out = new Map<string, number>();
  for (const { account } of banks) {
    const covered = averagingMonths(prior, firstDays.get(account));
    const total = rows
      .filter((r) => r.account === account && covered.includes(r.month))
      .reduce((sum, r) => sum + r.amount, 0);
    if (total > 0) out.set(account, total / covered.length);
  }
  return out;
}

/**
 * Everyday spend per day on each bank account: cash, Bit, debit purchases and one-off debits,
 * after taking out the recurring items that are forecast separately.
 */
async function dailyRates(
  db: SqlClient,
  workspaceId: number,
  today: string,
  banks: BankAccount[],
  series: { account: string; status: string; cadence: string; expectedAmount: number }[],
): Promise<Map<string, number>> {
  const from = addDays(today, -WINDOW_DAYS);
  const rows = await listSpendByAccountSince(db, String(workspaceId), from, BANKS);
  const bankSet = new Set(banks.map((b) => b.account));
  const recurring = new Map<string, number>();
  for (const s of series) {
    if (s.status !== "suggested") continue;
    const perMonth =
      s.cadence === "weekly"
        ? s.expectedAmount * (52 / 12)
        : s.cadence === "yearly"
          ? s.expectedAmount / 12
          : s.expectedAmount;
    recurring.set(s.account, (recurring.get(s.account) ?? 0) + perMonth);
  }
  const out = new Map<string, number>();
  for (const r of rows) {
    if (!bankSet.has(r.account)) continue;
    const everyday = Math.max(0, r.amount - (recurring.get(r.account) ?? 0) * 3);
    out.set(r.account, everyday / WINDOW_DAYS);
  }
  return out;
}

/**
 * The 90-day balance of every bank account: salary, card statements mapped to the bank that pays
 * them, recurring debits, planned purchases and everyday spending, each with a low/high band.
 */
export async function buildAccountsForecast(
  workspaceId: number,
  today = israelToday(),
  days = WINDOW_DAYS,
): Promise<BalanceForecastPayload | null> {
  if (!v3Database()) return legacy.buildAccountsForecast(workspaceId, today, days);
  const db = requireV3Database();
  const banks = await bankAccounts(db, workspaceId);
  if (!banks.length) return null;

  const billingDay = Number(process.env.CARD_BILLING_DAY) || 10;
  const { cards, insights } = await loadBankInsights(workspaceId, today, billingDay);
  const primary = banks[0] ?? null;
  const links = await cardBankLinks(db, workspaceId, banks, cards, primary);
  const bankOf = new Map(links.map((l) => [l.card, l.bank]));
  const bankSet = new Set(banks.map((b) => b.account));
  const events: AccountEventInput[] = [];
  const horizonEnd = addDays(today, days);
  const tomorrow = addDays(today, 1);

  // Salary: each account's own average income, on the payday the household already uses.
  const active = await getPlanPg(db, workspaceId);
  const payday = active.monthStartDay;
  for (const [account, income] of await incomeByAccount(db, workspaceId, today, banks)) {
    if (!(income > 0)) continue;
    const [y, m] = today.split("-").map(Number);
    for (let k = 0; k <= Math.ceil(days / 28) + 1; k++) {
      const date = monthDay(y, m - 1 + k, payday);
      if (date < tomorrow || date > horizonEnd) continue;
      events.push({ date, account, name: "", amount: income, kind: "income", estimated: true });
    }
  }

  // Direct bank debits: detected subscriptions and hand-entered commitments.
  for (const o of await bankObligations(workspaceId, insights.series, tomorrow, horizonEnd)) {
    const account = o.account && bankSet.has(o.account) ? o.account : primary?.account;
    if (!account) continue;
    events.push({
      date: o.date,
      account,
      name: o.name,
      amount: -o.total,
      kind: "recurring",
      estimated: true,
    });
  }

  // Card statements land in the bank that pays the card.
  const cardBills = forecastCards({
    today,
    cards: insights.cards,
    series: insights.series,
    installments: insights.installments,
  });
  // A bill dated today is still due unless a same-amount bank transfer already paid it.
  const outgoingToday = await listOutgoingTransfersOn(db, String(workspaceId), today, BANKS);
  const paidToday = matchPaidBills(
    today,
    cardBills.map((b) => ({ date: b.date, total: b.total })),
    outgoingToday,
  );
  for (const bill of cardBills) {
    if (!bill.account || bill.date < today || bill.date > horizonEnd) continue;
    if (bill.date === today) {
      const i = paidToday.findIndex(
        (paid) => paid.date === bill.date && Math.abs(paid.total - bill.total) < 0.01,
      );
      if (i >= 0) {
        paidToday.splice(i, 1);
        continue;
      }
    }
    const account = bankOf.get(bill.account) ?? primary?.account;
    if (!account || account === EXTERNAL_BANK) continue;
    const card = cards.find((c) => c.account === bill.account);
    events.push({
      date: bill.date,
      account,
      name: card?.name ?? cardName("", bill.account),
      amount: -bill.total,
      kind: "card",
      estimated: true,
      card: bill.account,
    });
  }

  // Planned purchases: a bank item leaves its own account, a card item leaves with the statement.
  for (const p of await plannedPaymentsForForecastPg(db, workspaceId, today, billingDay)) {
    if (!p.account) continue;
    const account =
      p.accountKind === "bank"
        ? bankSet.has(p.account)
          ? p.account
          : primary?.account
        : (bankOf.get(p.account) ?? primary?.account);
    if (!account || account === EXTERNAL_BANK) continue;
    // A date that passed without the row arriving is still expected, from tomorrow.
    const date = p.chargeDate < tomorrow ? tomorrow : p.chargeDate;
    if (date > horizonEnd) continue;
    const installment = p.n > 1 || p.chargeMonth ? ` (${p.n})` : "";
    events.push({
      date,
      account,
      name: `${p.description}${installment}`,
      amount: -p.amount,
      kind: "planned",
      estimated: false,
      card: p.accountKind === "card" ? p.account : null,
    });
  }

  const rates = await dailyRates(db, workspaceId, today, banks, insights.series);
  const forecast = projectAccounts({
    today,
    accounts: banks.map((b) => ({
      account: b.account,
      name: b.name,
      provider: b.provider,
      balance: b.balance,
      balanceDate: b.balanceDate,
      dailyRate: rates.get(b.account) ?? 0,
    })),
    events,
    days,
    buffer: await cashReservePg(db, workspaceId),
  });

  return { ...forecast, cardBanks: links };
}
