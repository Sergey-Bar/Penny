import "server-only";
import { pennyEnv } from "@/lib/legacy-names";
import { resolveEngineChoice } from "./engines";

const FORK_PROVIDERS = new Set(["isracard", "max"]);

// These scrapers read a cross-origin transaction/login iframe, which Chromium's site isolation blocks.
const SITE_ISOLATION_PROVIDERS = new Set([
  "cal",
  "mizrahi",
  "beinleumi",
  "massad",
  "otsarHahayal",
  "pagi",
]);

/** Site isolation stays on for every other provider, so automation is not weakened unnecessarily. */
export function needsSiteIsolationDisabled(provider: string): boolean {
  return SITE_ISOLATION_PROVIDERS.has(provider);
}

/**
 * Isracard and Max can use @sergienko4/israeli-bank-scrapers (browserless, reports window coverage).
 * Opt-in: rows from the two libraries are not guaranteed to hash the same, so switching an existing
 * install could store duplicates of transactions already saved.
 */
export function usesScraperFork(
  provider: string,
  env: Record<string, string | undefined> = process.env,
  preferenceEngine?: string | null,
): boolean {
  if (preferenceEngine) return preferenceEngine === "sergienko4-israeli-bank-scrapers";
  return pennyEnv("SCRAPER_FORK", env) === "1" && FORK_PROVIDERS.has(provider);
}

/**
 * Per-account engine resolution. The stored preference wins; the old `SCRAPER_FORK` environment
 * flag is only a migration fallback and the registry default applies otherwise.
 */
export function selectedScraperEngine(
  provider: string,
  options: {
    env?: Record<string, string | undefined>;
    preference?: {
      provider: string;
      chosenEngine: string;
      fallbackOrder?: readonly string[];
    } | null;
  } = {},
): ReturnType<typeof resolveEngineChoice> {
  return resolveEngineChoice(provider, options);
}
