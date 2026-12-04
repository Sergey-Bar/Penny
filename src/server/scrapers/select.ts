import "server-only";
import { pennyEnv } from "@/lib/legacy-names";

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
): boolean {
  return pennyEnv("SCRAPER_FORK", env) === "1" && FORK_PROVIDERS.has(provider);
}
