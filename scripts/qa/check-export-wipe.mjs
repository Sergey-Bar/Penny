#!/usr/bin/env node
/**
 * DB-09 gate: every workspace table is either exported or omitted with a reason, every exported
 * table reaches the JSON, child rows travel with their parent, and deleteWorkspace wipes every
 * workspace table. A new table without a classification fails the gate.
 *
 *   npm run check:export-wipe
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "export-wipe",
  file: "tests/export-wipe.test.ts",
  minTests: 6,
  describe: "check:export-wipe",
});

if (!result.ok) {
  console.error(`check:export-wipe: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
