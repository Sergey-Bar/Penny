#!/usr/bin/env node
/**
 * Source freshness gate: every configured provider gets a fresh/stale/never/error answer, the stale
 * threshold is 48 hours, and a success clears an old cooldown.
 *
 *   npm run check:source-freshness
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "source-freshness",
  file: "tests/source-freshness.test.ts",
  minTests: 8,
  describe: "check:source-freshness",
});

if (!result.ok) {
  console.error(`check:source-freshness: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
