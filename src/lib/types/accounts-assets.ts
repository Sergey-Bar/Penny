import type { FundComparison, FundSource } from "./planning";

export type BankProvider =
  | "isracard"
  | "cal"
  | "max"
  | "amex"
  | "hapoalim"
  | "leumi"
  | "mizrahi"
  | "discount"
  | "mercantile"
  | "beinleumi"
  | "otsarHahayal"
  | "union"
  | "pagi"
  | "yahav"
  | "massad"
  | "beyahadBishvilha"
  | "behatsdaa"
  | "oneZero"
  | "openBanking"
  | "wise"
  | "financy"
  | "moneytor"
  | "riseup"
  | "shavve"
  | "paypal"
  | "ibkr"
  | "crypto"
  | "lunchflow"
  | "simplefin"
  | "monobank"
  | "enablebanking"
  | "akahu"
  | "walutomat"
  | "plaid"
  | "synci"
  | "moneymatter"
  | "payoneer";

interface CredentialField {
  key: string;
  label: string;
  type: string;
  placeholder?: string;
  hint?: string;
  maxLength?: number;
  exactLength?: number;
  numeric?: boolean;
}

export type BankKind = "bank" | "card";

export interface BankProviderInfo {
  id: BankProvider;
  name: string;
  kind: BankKind;
  color: string;
  blurb: string;
  /** Domain used to fetch the favicon logo via Google's S2 API. */
  domain: string;
  credentialFields: CredentialField[];
  enabled: boolean;
  /**
   * True when the underlying scraper supports OTP-driven login flows that we
   * can drive in-process. Currently only OneZero — Hapoalim/Leumi/etc. expose
   * the methods on the base interface but no concrete implementation, so 2FA
   * on those banks falls back to the manual (showBrowser) path.
   */
  supportsProgrammaticTwoFactor?: boolean;
  /** Connects through an official API rather than a browser login, so browser 2FA does not apply. */
  usesApi?: boolean;
  /**
   * Browser scrapers are beta by policy: a bank can change its site and break the login until the
   * library catches up. New API connectors also start in beta. The badge is informational and does
   * not block connecting; a one-time acknowledgement explains the risk.
   */
  beta?: boolean;
  betaNote?: string;
}

export interface Integration {
  id: number;
  provider: string;
  label: string;
  createdAt: string;
  updatedAt: string;
  lastSyncAt: string | null;
  transactionCount: number;
  /** True when the user has flagged this bank as needing manual 2FA (showBrowser fallback). */
  requiresManualTwoFactor: boolean;
  /** True when a long-term OTP token is already stored (programmatic 2FA banks only). */
  hasTwoFactorToken: boolean;
  /** Explicit household consent record for storing this credential. */
  consentedAt?: string | null;
  consentedBy?: string | null;
  /** The household member who owns this credential; null means workspace-owned (legacy). */
  ownerProfileId?: string | null;
  /** Explicit share: shared with every member, or private to the owner and admins. */
  visibility?: "private" | "shared";
  /** Access control is on and this credential still has no owner: ask the household to assign one. */
  needsOwnerReview?: boolean;
}

export interface Quote {
  symbol: string;
  name: string;
  /** In `currency` (Tel Aviv agorot already converted to ILS). */
  price: number;
  currency: string;
  /** Fractions, e.g. 0.012 = +1.2%. Null when there is no base. */
  changeDay: number | null;
  changeYtd: number | null;
  change12m: number | null;
  /** About 52 closes over the past year, oldest first. */
  series: number[];
  /** Dates matching `series` (YYYY-MM-DD), when known. */
  seriesDates?: string[];
  asOf: string;
  /** True when Yahoo could not be reached and this is the last saved quote. */
  stale: boolean;
}

export interface MarketsPayload {
  items: { symbol: string; key: string; group: string; quote: Quote | null }[];
}

export const ASSET_TYPES = [
  "cash",
  "deposit",
  "bond",
  "stock",
  "fund",
  "study_fund",
  "provident",
  "pension",
  "real_estate",
  "business",
  "metal",
  "crypto",
  "vehicle",
  "other",
] as const;
export const LIABILITY_TYPES = ["mortgage", "loan", "credit", "other_liability"] as const;
export type AssetType = (typeof ASSET_TYPES)[number] | (typeof LIABILITY_TYPES)[number];

export interface AssetInput {
  name: string;
  type: AssetType;
  currency: string;
  symbol: string | null;
  quantity: number | null;
  manualValue: number | null;
  costBasis: number | null;
  /** ILS per unit of `currency` when bought, for a foreign holding; splits its gain into price and exchange rate. */
  costFx?: number | null;
  liquid: boolean;
  note: string | null;
  /** Management fees, % a year (pension, study and provident funds). */
  feeDeposit: number | null;
  feeBalance: number | null;
  monthlyDeposit: number | null;
  /** Debts: yearly interest % and monthly payment. */
  interestRate: number | null;
  monthlyPayment: number | null;
  /** Fund in the Finance Ministry's public data, for pension / study / provident funds. */
  fundId?: number | null;
  fundSource?: FundSource | null;
  /** 0–100. The rest belongs to another household member or a third party. */
  ownershipSharePct?: number;
  /** How the household came to own it: self, joint, gift, inherited or other. */
  origin?: "self" | "joint" | "gift" | "inherited" | "other";
  /** For a voucher/prepaid balance: the day it stops being usable, YYYY-MM-DD. */
  expiresOn?: string | null;
  city?: string | null;
  street?: string | null;
  rooms?: number | null;
  sizeM2?: number | null;
  purchasePrice?: number | null;
  /** "YYYY-MM" */
  purchaseMonth?: string | null;
}

/** "index" = purchase price revalued by the CBS dwelling price index. */
interface PropertyEstimate {
  method: "index";
  value: number;
  change: number;
  indexMonth: string;
}

export interface Asset extends AssetInput {
  id: number;
  isLiability: boolean;
  /** Raw pension-report JSON for pension, provident and study-fund rows. */
  details?: string | null;
  /** "bank" = a synced account balance, updated automatically and not editable. */
  source?: "bank";
  /** For synced balances: the bank or card company id, so the name can be shown in the user's language. */
  provider?: string;
  /** For synced balances: the account number, to list its transactions. */
  accountNumber?: string;
  updatedAt?: string;
  /** Current value in its own currency and in ILS (null if no price or FX rate). */
  value: number | null;
  valueIls: number | null;
  /** Unrealised gain in ILS, when a cost basis is set. */
  gainIls: number | null;
  /** The part of `gainIls` that came from the exchange rate (needs `costFx`). */
  fxGainIls?: number | null;
  quote: Quote | null;
  fund?: FundComparison | null;
  estimate?: PropertyEstimate | null;
  /** When the ILS value last changed (snapshot date, null = today) and by how much. */
  change?: {
    since: string | null;
    prevIls: number | null;
    changeIls: number | null;
    changePct: number | null;
  } | null;
}

export interface AssetsPayload {
  assets: Asset[];
  /** Pension, provident and study-fund rows, already parsed for the pension views. */
  pension?: import("../pension-overview").PensionHolding[];
  /** Outstanding private loans with family and friends; separate from the assets list. */
  privateLoans?: import("../person-loans").PersonLoanTotals;
  totals: {
    assets: number;
    liquid: number;
    liabilities: number;
    /** 25% of unrealised gains on taxable holdings (not pension, study fund or provident). */
    deferredTax: number;
    netWorth: number;
    /** Net worth that can fund early retirement: liquid assets minus non-mortgage debt and deferred tax. */
    liquidNetWorth: number;
  };
  history: { date: string; netWorth: number; manual?: boolean }[];
  /** The same history split into the sidebar's wealth groups, for the stacked chart. */
  historyByGroup?: import("../net-worth-history").NetWorthGroupPoint[];
  benchmarks: { symbol: string; change12m: number | null; changeYtd: number | null }[];
}

export interface FiPayload {
  /** Averages over the last up-to-12 complete months that have transactions. */
  monthlyIncome: number;
  monthlyExpenses: number;
  monthsOfData: number;
  netWorth: number;
  liquidNetWorth: number;
  hasAssets: boolean;
  /** Cash and deposits, for the emergency fund and the cash forecast. */
  cashReserve: number;
  /** Unrealised losses on taxable holdings, which can offset gains this year. */
  taxableLosses: number;
  deferredTax: number;
  /** Spending per category, last 12 complete months vs the 12 before. */
  inflation: {
    rate: number | null;
    categories: {
      categoryId: number;
      name: string;
      color: string;
      previous: number;
      current: number;
      change: number;
      weight: number;
    }[];
  };
}

/** A bank/card/other account as an entity, not a free-text name that splits between "Leumi" and "1234". */
export interface Account {
  id: number;
  workspaceId: number;
  provider: string;
  kind: "bank" | "card" | "other";
  number: string;
  label: string;
  currency: string;
  isManual: boolean;
  archived: boolean;
  /** 0–100. The rest belongs to another household member or a third party. */
  ownershipSharePct: number;
  /** How the household came to own it: self, joint, gift, inherited or other. */
  origin: "self" | "joint" | "gift" | "inherited" | "other";
  /** Credit card billing cycle: charge day (1-28), or null when not configured. */
  cardChargeDay?: number | null;
  /** Days between a purchase and the card statement/posting, 0-30. */
  cardPostingDays?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AccountBalanceRow {
  accountId: number | null;
  provider: string;
  accountNumber: string;
  balance: number;
  source: "sync" | "file" | "manual" | "calculated";
  asOf: string | null;
  updatedAt: string;
}
