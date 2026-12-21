#!/usr/bin/env node
/**
 * SEC-03 gate: bank and pension scrapers run in separate, limited processes.
 *
 * The tests cover the supervisor contract (success, failure, crash, timeout, output cap), the
 * pension OTP/session bridge, and real imports of both scraper graphs through the loader, so the
 * isolation cannot silently disappear.
 *
 *   npm run check:scraper-isolation
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "scraper-isolation",
  file: ["tests/scraper-isolation.test.ts", "tests/pension-isolation.test.ts"],
  minTests: 16,
  describe: "check:scraper-isolation",
});

if (!result.ok) {
  console.error(`check:scraper-isolation: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
