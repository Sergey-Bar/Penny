#!/usr/bin/env node
/**
 * Evidence gate: every insight shown to a household has a source, an as-of date and a formula or
 * citation for each number. The test file maps every suggestion type and rejects the broken cases.
 *
 *   npm run check:evidence
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "evidence",
  file: "tests/evidence-contract.test.ts",
  minTests: 18,
  describe: "check:evidence",
});

if (!result.ok) {
  console.error(`check:evidence: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
