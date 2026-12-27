/**
 * Scraper engine registry. Each engine descriptor says which providers it serves, what it can do,
 * how it authenticates, its limits, known issues and its licence. Sync and the connection UI read
 * this registry instead of branching on library names.
 */

type EngineCapability =
  | "transactions"
  | "balances"
  | "otp"
  | "securities"
  | "holdings"
  | "history_coverage"
  | "browserless"
  | "business_sms"
  | "interactive_verification";

type EngineMaturity = "stable" | "beta" | "optional" | "experimental";

interface EngineCredentialField {
  key: string;
  label: string;
  type: "text" | "password" | "otp";
  required: boolean;
}

export interface ScraperEngineDescriptor {
  id: string;
  name: string;
  providerIds: readonly string[];
  kind: "bank" | "card" | "pension" | "securities" | "payments";
  capabilities: readonly EngineCapability[];
  credentialSchema: readonly EngineCredentialField[];
  authMode: "credentials" | "browser" | "browser_profile" | "api" | "file";
  historyLimits: string;
  otpSupport: boolean;
  securitiesSupport: boolean;
  maturity: EngineMaturity;
  /** True when the package is available in the app bundle today. */
  installed: boolean;
  knownIssues: readonly string[];
  sourceLibrary: string;
  licence: string;
  docsUrl: string;
  /** Providers for which this engine is the default when the user has no preference. */
  defaultFor?: readonly string[];
}

const CREDENTIALS: readonly EngineCredentialField[] = [
  { key: "id", label: "ID number", type: "text", required: true },
  { key: "card6Digits", label: "Card last 6 digits", type: "text", required: false },
  { key: "username", label: "Username", type: "text", required: true },
  { key: "password", label: "Password", type: "password", required: true },
];

export const BANK_PROVIDER_IDS = [
  "isracard",
  "cal",
  "max",
  "amex",
  "hapoalim",
  "leumi",
  "mizrahi",
  "discount",
  "mercantile",
  "beinleumi",
  "otsarHahayal",
  "union",
  "pagi",
  "yahav",
  "massad",
  "beyahadBishvilha",
  "behatsdaa",
  "oneZero",
] as const;

export const SCRAPER_ENGINES: readonly ScraperEngineDescriptor[] = [
  {
    id: "israeli-bank-scrapers",
    name: "Israeli bank scrapers",
    providerIds: [...BANK_PROVIDER_IDS],
    kind: "bank",
    capabilities: ["transactions", "balances", "otp"],
    credentialSchema: CREDENTIALS,
    authMode: "credentials",
    historyLimits: "Institution dependent; most cards and banks return up to 12 months per run",
    otpSupport: true,
    securitiesSupport: false,
    maturity: "stable",
    installed: true,
    knownIssues: [
      "Rows from this library and the browserless fork are not guaranteed to hash the same; switch only after a dry-run preview.",
    ],
    sourceLibrary: "israeli-bank-scrapers@6.13.0",
    licence: "MIT",
    docsUrl: "https://github.com/eshaham/israeli-bank-scrapers",
    defaultFor: [...BANK_PROVIDER_IDS],
  },
  {
    id: "sergienko4-israeli-bank-scrapers",
    name: "Israeli bank scrapers (browserless fork)",
    providerIds: ["isracard", "max"],
    kind: "card",
    capabilities: ["transactions", "balances", "otp", "history_coverage", "browserless"],
    credentialSchema: CREDENTIALS,
    authMode: "credentials",
    historyLimits:
      "Reports the coverage window per run; typically up to 12 months for Isracard and Max",
    otpSupport: true,
    securitiesSupport: false,
    maturity: "beta",
    installed: true,
    knownIssues: [
      "Different transaction hashes from israeli-bank-scrapers; a dry-run comparison is required before switching an existing account.",
      "Opt-in only; default remains israeli-bank-scrapers for Isracard and Max.",
    ],
    sourceLibrary: "@sergienko4/israeli-bank-scrapers@10.1.1",
    licence: "MIT",
    docsUrl: "https://github.com/sergienko4/israeli-bank-scrapers",
  },
  {
    id: "accounter-modern-poalim-scraper",
    name: "Modern Hapoalim and Isracard scraper",
    providerIds: ["hapoalim", "isracard"],
    kind: "bank",
    capabilities: ["transactions", "balances", "business_sms", "otp"],
    credentialSchema: [
      { key: "userCode", label: "User code", type: "text", required: true },
      { key: "password", label: "Password", type: "password", required: true },
      { key: "id", label: "ID number", type: "text", required: false },
    ],
    authMode: "credentials",
    historyLimits: "Institution dependent; typed raw responses include the reported date range",
    otpSupport: true,
    securitiesSupport: false,
    maturity: "optional",
    installed: false,
    knownIssues: [
      "Optional engine; default stays israeli-bank-scrapers until a dry-run parity check passes.",
      "Clean-room adapter; attribution in NOTICE.md.",
    ],
    sourceLibrary: "@accounter/modern-poalim-scraper@0.11.0",
    licence: "MIT",
    docsUrl: "https://github.com/Urigo/accounter-fullstack",
  },
  {
    id: "hapoalim-securities",
    name: "Hapoalim securities",
    providerIds: ["hapoalimSecurities"],
    kind: "securities",
    capabilities: ["securities", "holdings", "balances"],
    credentialSchema: CREDENTIALS,
    authMode: "credentials",
    historyLimits: "Current holdings and price history as reported by the account",
    otpSupport: true,
    securitiesSupport: true,
    maturity: "stable",
    installed: true,
    knownIssues: [
      "Uses the existing securities path; restatement review applies to every rewritten row.",
    ],
    sourceLibrary: "israeli-bank-scrapers (securities flow)",
    licence: "MIT",
    docsUrl: "https://github.com/eshaham/israeli-bank-scrapers",
  },
  {
    id: "israeli-pension-scrapers",
    name: "Israeli pension scrapers",
    providerIds: ["pension", "altshulerShaham", "phoenix", "excellenceTrade"],
    kind: "pension",
    capabilities: ["holdings", "balances", "otp"],
    credentialSchema: CREDENTIALS,
    authMode: "credentials",
    historyLimits: "Current pension products and reports as published by the provider",
    otpSupport: true,
    securitiesSupport: false,
    maturity: "stable",
    installed: true,
    knownIssues: [
      "Provider flows change without notice; a failed login is surfaced with a fallback to report import.",
    ],
    sourceLibrary: "israeli-pension-scrapers@0.1.0 plus Penny custom scrapers",
    licence: "MIT",
    docsUrl: "https://www.npmjs.com/package/israeli-pension-scrapers",
    defaultFor: ["pension", "altshulerShaham", "phoenix", "excellenceTrade"],
  },
  {
    id: "payoneer-browser",
    name: "Payoneer browser scraper",
    providerIds: ["payoneer"],
    kind: "payments",
    capabilities: ["transactions", "balances", "interactive_verification"],
    credentialSchema: [
      { key: "email", label: "Payoneer email", type: "text", required: true },
      { key: "password", label: "Payoneer password", type: "password", required: true },
      {
        key: "profileDir",
        label: "Optional browser profile folder",
        type: "text",
        required: false,
      },
    ],
    authMode: "browser_profile",
    historyLimits: "Completed activity in the selected date range; pending rows are not imported",
    otpSupport: true,
    securitiesSupport: false,
    maturity: "beta",
    installed: false,
    knownIssues: [
      "The browser window always opens and sign-in can take up to 15 minutes.",
      "Optional persistent browser profile folder is unencrypted and must be stored with user consent.",
      "Only completed activity is imported; pending rows wait for the next run.",
    ],
    sourceLibrary: "Accounter-derived MIT pattern (clean-room adapter)",
    licence: "MIT",
    docsUrl: "https://github.com/Urigo/accounter-fullstack",
  },
] as const;

export const ENGINES_BY_ID: ReadonlyMap<string, ScraperEngineDescriptor> = new Map(
  SCRAPER_ENGINES.map((engine) => [engine.id, engine]),
);

export function getEngine(id: string): ScraperEngineDescriptor | undefined {
  return ENGINES_BY_ID.get(id);
}

export function enginesForProvider(provider: string): ScraperEngineDescriptor[] {
  return SCRAPER_ENGINES.filter((engine) => engine.providerIds.includes(provider));
}

export function defaultEngineFor(provider: string): string {
  const engine = SCRAPER_ENGINES.find((candidate) => candidate.defaultFor?.includes(provider));
  return engine?.id ?? "israeli-bank-scrapers";
}

export interface EnginePreference {
  provider: string;
  chosenEngine: string;
  fallbackOrder?: readonly string[];
}

export interface EngineChoice {
  provider: string;
  engine: string;
  source: "preference" | "env_fallback" | "default";
}

export function prefersFork(provider: string): boolean {
  return provider === "isracard" || provider === "max";
}

/**
 * Resolves the engine for a provider: an explicit per-account preference wins, then the legacy
 * `SCRAPER_FORK` environment flag for migration, then the registry default. Unknown preferences are
 * ignored rather than trusted.
 */
export function resolveEngineChoice(
  provider: string,
  options: {
    preference?: EnginePreference | null;
    env?: Record<string, string | undefined>;
  } = {},
): EngineChoice {
  const available = enginesForProvider(provider).map((engine) => engine.id);
  const preferred = options.preference?.chosenEngine;
  if (preferred && available.includes(preferred)) {
    return { provider, engine: preferred, source: "preference" };
  }
  const env = options.env ?? process.env;
  const forkFlag = env.SCRAPER_FORK === "1" || env.PENNY_SCRAPER_FORK === "1";
  if (forkFlag && prefersFork(provider) && available.includes("sergienko4-israeli-bank-scrapers")) {
    return { provider, engine: "sergienko4-israeli-bank-scrapers", source: "env_fallback" };
  }
  return { provider, engine: defaultEngineFor(provider), source: "default" };
}

export interface EnginePreferenceProblem {
  field: string;
  problem: string;
}

export function validateEnginePreference(input: {
  provider: string;
  chosenEngine: string;
  fallbackOrder?: readonly string[];
}): EnginePreferenceProblem[] {
  const problems: EnginePreferenceProblem[] = [];
  if (!input.provider.trim()) problems.push({ field: "provider", problem: "provider is required" });
  const available = enginesForProvider(input.provider);
  if (available.length === 0) {
    problems.push({
      field: "provider",
      problem: `provider ${input.provider} has no registered engine`,
    });
    return problems;
  }
  const engine = getEngine(input.chosenEngine);
  if (!engine)
    problems.push({
      field: "chosenEngine",
      problem: `engine ${input.chosenEngine} is not registered`,
    });
  else if (!engine.providerIds.includes(input.provider)) {
    problems.push({
      field: "chosenEngine",
      problem: `engine ${input.chosenEngine} does not serve ${input.provider}`,
    });
  }
  for (const fallback of input.fallbackOrder ?? []) {
    const fallbackEngine = getEngine(fallback);
    if (!fallbackEngine || !fallbackEngine.providerIds.includes(input.provider)) {
      problems.push({
        field: "fallbackOrder",
        problem: `fallback engine ${fallback} does not serve ${input.provider}`,
      });
    }
  }
  return problems;
}
