#!/usr/bin/env node
/**
 * DI-01 gate: run the data-integrity scenario matrix and record its result.
 *
 * The matrix is the test file, so the gate cannot drift from the assertions. This script only
 * runs the file, reads the machine report, and fails when a scenario is missing, skipped or red.
 *
 *   npm run check:data-integrity
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "data-integrity",
  file: "tests/data-integrity-scenarios.test.ts",
  minTests: 30,
  describe: "check:data-integrity",
});

if (!result.ok) {
  console.error(`check:data-integrity: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
