/**
 * The source registry: one catalogue for every way data enters a workspace.
 *
 * `BANK_PROVIDERS` remains the detailed bank/card data (credential fields, brand, beta). This module
 * wraps it with the file and message sources and adds the fields setup, health, import and support
 * need: group, mode, fallback and how health is reported. Adding a source means adding it here, and
 * `check:source-registry` fails if a bank provider or an import format is missing.
 */
import { BANK_PROVIDERS, type BankProvider, type BankProviderInfo } from "./types";

export type SourceGroup = "bank" | "card" | "international" | "file" | "message";
type SourceMode = "scraper" | "api" | "file" | "manual" | "message";
type SourceHealth = "sync-run" | "import" | "none";

export interface SourceEntry {
  id: string;
  name: string;
  group: SourceGroup;
  mode: SourceMode;
  enabled: boolean;
  beta?: boolean;
  /** Import format for file sources; absent for banks and messages. */
  format?: string;
  /** Fixture used by the contract/corpus tests, relative to the repo. */
  fixture?: string;
  /** What the user can do when this source is unavailable. */
  fallback: string;
  health: SourceHealth;
  /** The bank/card provider id, when this source is one. */
  providerId?: BankProvider;
  /** The detailed bank/card row used by setup and the connection cards. */
  bank?: BankProviderInfo;
}

/** Providers that are not an Israeli bank/card scraper and read through an API. */
const INTERNATIONAL = new Set<BankProvider>([
  "openBanking",
  "wise",
  "financy",
  "moneytor",
  "riseup",
  "paypal",
  "ibkr",
  "crypto",
  "lunchflow",
  "simplefin",
  "monobank",
  "enablebanking",
  "akahu",
  "walutomat",
  "plaid",
  "synci",
  "moneymatter",
  "payoneer",
]);

const API_MODES = INTERNATIONAL;

function bankSource(provider: (typeof BANK_PROVIDERS)[number]): SourceEntry {
  const international = INTERNATIONAL.has(provider.id);
  return {
    id: provider.id,
    name: provider.name,
    group: international ? "international" : provider.kind,
    mode: API_MODES.has(provider.id) ? "api" : "scraper",
    enabled: provider.enabled,
    beta: provider.beta,
    fallback: international
      ? "Import the provider's statement, or enter the rows manually."
      : "Import the bank or card statement as a file, or enter the rows manually.",
    health: "sync-run",
    providerId: provider.id,
    bank: provider,
  };
}

export const FILE_SOURCES: SourceEntry[] = [
  {
    id: "file:csv",
    name: "CSV",
    group: "file",
    mode: "file",
    enabled: true,
    format: "csv",
    fixture: "tests/fixtures/import-corpus",
    fallback: "Enter the rows manually.",
    health: "import",
  },
  {
    id: "file:xlsx",
    name: "Excel",
    group: "file",
    mode: "file",
    enabled: true,
    format: "xlsx",
    fixture: "tests/import-corpus.test.ts",
    fallback: "Save the sheet as CSV and import it.",
    health: "import",
  },
  {
    id: "file:ofx",
    name: "OFX / QFX",
    group: "file",
    mode: "file",
    enabled: true,
    format: "ofx",
    fixture: "tests/fixtures/import-corpus",
    fallback: "Download the CSV export instead.",
    health: "import",
  },
  {
    id: "file:qif",
    name: "QIF",
    group: "file",
    mode: "file",
    enabled: true,
    format: "qif",
    fixture: "tests/fixtures/import-corpus",
    fallback: "Enter the rows manually.",
    health: "import",
  },
  {
    id: "file:html",
    name: "HTML table",
    group: "file",
    mode: "file",
    enabled: true,
    format: "html",
    fixture: "tests/fixtures/import-corpus/html-table.xls",
    fallback: "Print or save the table as CSV.",
    health: "import",
  },
];

const MESSAGE_SOURCES: SourceEntry[] = [
  {
    id: "sms",
    name: "Bank text message",
    group: "message",
    mode: "message",
    enabled: true,
    fallback: "Enter the charge manually.",
    health: "none",
  },
  {
    id: "manual",
    name: "Manual entry",
    group: "message",
    mode: "manual",
    enabled: true,
    fallback: "A source can be added later; manual rows are never removed.",
    health: "none",
  },
];

export const SOURCES: SourceEntry[] = [
  ...BANK_PROVIDERS.map(bankSource),
  ...FILE_SOURCES,
  ...MESSAGE_SOURCES,
];

export function sourceById(id: string): SourceEntry | null {
  return SOURCES.find((source) => source.id === id) ?? null;
}

export function sourcesByGroup(group: SourceGroup): SourceEntry[] {
  return SOURCES.filter((source) => source.group === group);
}

/** Setup shows the bank/card/international entries in the registry, in bank order. */
export const CONNECTABLE_SOURCES = SOURCES.filter(
  (source) => source.enabled && source.bank !== undefined && source.id !== "openBanking",
);
