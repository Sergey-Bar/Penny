#!/usr/bin/env node
/**
 * DOM-11 gate: the per-domain completeness score must answer "what is missing" for every domain,
 * include optional domains only when relevant, and never award credit for negative counts.
 *
 *   npm run check:data-completeness
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "data-completeness",
  file: "tests/data-completeness.test.ts",
  minTests: 8,
  describe: "check:data-completeness",
});

if (!result.ok) {
  console.error(`check:data-completeness: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
