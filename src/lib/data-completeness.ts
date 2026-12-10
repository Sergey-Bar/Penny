/**
 * DOM-11: per-domain data completeness.
 *
 * The score answers one question for the household: what is still missing before the picture can
 * be trusted? Each domain names the signals it needs and the next action. It is pure and key-based
 * so the he/en/ru surface can translate the labels without a second scoring model.
 */

type CompletenessDomainKey =
  | "cashflow"
  | "household"
  | "goals"
  | "investments"
  | "pension"
  | "insurance"
  | "documents"
  | "tax"
  | "debt"
  | "business";

type CompletenessSignalKey =
  | "transactions"
  | "accounts"
  | "profiles"
  | "goals"
  | "investments"
  | "pension"
  | "insurance"
  | "documents"
  | "taxLots"
  | "debts"
  | "business";

type CompletenessStatus = "complete" | "partial" | "missing" | "not_applicable";

export interface DataCompletenessInput {
  transactions: number;
  accounts: number;
  profiles?: number;
  goals?: number;
  investments?: number;
  pension?: number;
  insurance?: number;
  documents?: number;
  taxLots?: number;
  debts?: number;
  business?: number;
  /** Optional domains are excluded from the denominator unless the household marks them relevant. */
  applicable?: Partial<Record<CompletenessDomainKey, boolean>>;
}

interface CompletenessMissingSignal {
  key: CompletenessSignalKey;
  nextAction: string;
}

interface CompletenessDomain {
  key: CompletenessDomainKey;
  labelKey: `completeness.domain.${CompletenessDomainKey}`;
  weight: number;
  status: CompletenessStatus;
  signals: { key: CompletenessSignalKey; count: number; present: boolean }[];
  missing: CompletenessMissingSignal[];
  nextAction: string | null;
}

export interface DataCompleteness {
  score: number;
  complete: boolean;
  domains: CompletenessDomain[];
  missing: CompletenessMissingSignal[];
}

interface DomainDefinition {
  key: CompletenessDomainKey;
  weight: number;
  optional?: boolean;
  signals: { key: CompletenessSignalKey; nextAction: string }[];
}

const DOMAINS: DomainDefinition[] = [
  {
    key: "cashflow",
    weight: 20,
    signals: [
      { key: "transactions", nextAction: "import_transactions" },
      { key: "accounts", nextAction: "connect_account" },
    ],
  },
  {
    key: "household",
    weight: 10,
    signals: [{ key: "profiles", nextAction: "add_profile" }],
  },
  {
    key: "goals",
    weight: 10,
    signals: [{ key: "goals", nextAction: "set_goal" }],
  },
  {
    key: "investments",
    weight: 12,
    signals: [{ key: "investments", nextAction: "add_investment" }],
  },
  {
    key: "pension",
    weight: 12,
    signals: [{ key: "pension", nextAction: "add_pension" }],
  },
  {
    key: "insurance",
    weight: 8,
    signals: [{ key: "insurance", nextAction: "add_insurance" }],
  },
  {
    key: "documents",
    weight: 8,
    optional: true,
    signals: [{ key: "documents", nextAction: "upload_document" }],
  },
  {
    key: "tax",
    weight: 8,
    optional: true,
    signals: [{ key: "taxLots", nextAction: "add_tax_lot" }],
  },
  {
    key: "debt",
    weight: 6,
    optional: true,
    signals: [{ key: "debts", nextAction: "add_debt" }],
  },
  {
    key: "business",
    weight: 6,
    optional: true,
    signals: [{ key: "business", nextAction: "add_business" }],
  },
];

const countOf = (input: DataCompletenessInput, key: CompletenessSignalKey): number => {
  const value = input[key];
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
};

export function dataCompleteness(input: DataCompletenessInput): DataCompleteness {
  let earned = 0;
  let denominator = 0;
  const missing: CompletenessMissingSignal[] = [];

  const domains = DOMAINS.map((definition): CompletenessDomain => {
    const applicable = definition.optional ? input.applicable?.[definition.key] === true : true;
    const signals = definition.signals.map((signal) => {
      const count = countOf(input, signal.key);
      return { key: signal.key, count, present: count > 0 };
    });
    const missingSignals = definition.signals
      .filter((signal) => !signals.find((row) => row.key === signal.key)?.present)
      .map((signal) => ({ key: signal.key, nextAction: signal.nextAction }));
    const presentCount = signals.filter((signal) => signal.present).length;
    const status: CompletenessStatus = !applicable
      ? "not_applicable"
      : presentCount === signals.length
        ? "complete"
        : presentCount === 0
          ? "missing"
          : "partial";

    if (applicable) {
      denominator += definition.weight;
      earned += (definition.weight * presentCount) / signals.length;
      missing.push(...missingSignals);
    }

    return {
      key: definition.key,
      labelKey: `completeness.domain.${definition.key}` as const,
      weight: definition.weight,
      status,
      signals,
      missing: missingSignals,
      nextAction: missingSignals[0]?.nextAction ?? null,
    };
  });

  const score = denominator === 0 ? 100 : Math.round((earned / denominator) * 100);
  return {
    score,
    complete: score === 100,
    domains,
    missing,
  };
}
