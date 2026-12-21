import "server-only";

import fs from "node:fs";
import path from "node:path";
import { dataDir } from "@/server/lib/data-dir";
import type { PensionFund } from "@/lib/pension";
import type { ScrapeArgs } from "./custom-scrapers";
import type { ScrapeOutcome } from "./parsers";

type Scrape = (args: ScrapeArgs) => Promise<ScrapeOutcome>;

// Error screenshots can contain the member's name and balances, so they are opt-in only and the
// folder is cleaned on every sync while the flag is off.
const library: Scrape = async (args) => {
  const options: ScrapeArgs = { ...args };
  if (process.env.PENNY_PENSION_DEBUG === "true") {
    const dir = path.join(dataDir(), "pension-debug");
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    options.screenshotPath = path.join(dir, `${args.fundId}-error.png`);
  } else {
    fs.rmSync(path.join(dataDir(), "pension-debug"), { recursive: true, force: true });
  }
  return (await import("israeli-pension-scrapers")).scrapePension(options);
};

const custom =
  (fund: "altshuler" | "phoenix" | "excellence" | "harel"): Scrape =>
  async (args) =>
    (await import("./custom-scrapers")).scrapeCustom(fund, args);

/** Which scraper reads each fund. */
const SCRAPERS: Record<PensionFund, Scrape> = {
  meitav: library,
  harel: custom("harel"),
  migdal: library,
  clal: library,
  menora: library,
  altshuler: custom("altshuler"),
  phoenix: custom("phoenix"),
  excellence: custom("excellence"),
};

/** Runs the real pension scraper graph in whichever process called it. */
export function scrapePensionInProcess(
  fundId: PensionFund,
  args: ScrapeArgs,
): Promise<ScrapeOutcome> {
  return SCRAPERS[fundId](args);
}
