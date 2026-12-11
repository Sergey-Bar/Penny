#!/usr/bin/env node
/**
 * IN-04 gate: the import corpus stays in CI.
 *
 * Every format (CSV, XLSX, OFX SGML/XML, QIF, HTML-as-XLS) and a spread of issuer layouts is parsed
 * from `tests/fixtures/import-corpus`; the manifest states the expected source, row count, date and
 * amount. A parser or fixture regression fails here before it reaches a household.
 *
 *   npm run check:import-corpus
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "import-corpus",
  file: "tests/import-corpus.test.ts",
  minTests: 12,
  describe: "check:import-corpus",
});

if (!result.ok) {
  console.error(`check:import-corpus: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
