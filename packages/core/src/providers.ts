/** Providers whose account is a bank account rather than a credit card. */
export const BANK_PROVIDERS = [
  "hapoalim",
  "leumi",
  "mizrahi",
  "discount",
  "mercantile",
  "beinleumi",
  "otsarHahayal",
  "pagi",
  "yahav",
  "massad",
  "union",
  "oneZero",
  "openBanking",
  "wise",
] as const;

export type BankProvider = (typeof BANK_PROVIDERS)[number];

const BANK_PROVIDERS_SET: ReadonlySet<string> = new Set(BANK_PROVIDERS);

export function isBankProvider(provider: string): provider is BankProvider {
  return BANK_PROVIDERS_SET.has(provider);
}
