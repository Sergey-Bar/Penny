#!/usr/bin/env node
/**
 * BOOK-01 gate: the bookkeeping surface is covered.
 *
 * Runs the business, VAT and tax-reserve suites as one focused proof. The full unit run still
 * covers them; this gate makes the bookkeeping closure explicit and fails on a missing or skipped
 * check.
 *
 *   npm run check:bookkeeping
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "bookkeeping",
  file: [
    "tests/business.test.ts",
    "tests/business-vat.test.ts",
    "tests/business-vat-db.test.ts",
    "tests/business-reserve.test.ts",
  ],
  minTests: 18,
  describe: "check:bookkeeping",
});

if (!result.ok) {
  console.error(`check:bookkeeping: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
