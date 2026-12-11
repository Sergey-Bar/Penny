#!/usr/bin/env node
/**
 * SEC-03 gate: the bank scraper runs in a separate, limited process.
 *
 * The test covers the supervisor contract (success, failure, crash, timeout, output cap) and a real
 * import of the scraper graph through the loader, so the isolation cannot silently disappear.
 *
 *   npm run check:scraper-isolation
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "scraper-isolation",
  file: "tests/scraper-isolation.test.ts",
  minTests: 7,
  describe: "check:scraper-isolation",
});

if (!result.ok) {
  console.error(`check:scraper-isolation: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
