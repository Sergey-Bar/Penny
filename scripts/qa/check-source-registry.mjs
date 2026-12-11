#!/usr/bin/env node
/**
 * IN-01 gate: one source registry.
 *
 * The test proves every bank/card provider, every import format in the corpus and the international
 * API sources are represented with a group, mode, fallback and health mode. Setup's connectable list
 * is derived from the same registry.
 *
 *   npm run check:source-registry
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "source-registry",
  file: "tests/source-registry.test.ts",
  minTests: 5,
  describe: "check:source-registry",
});

if (!result.ok) {
  console.error(`check:source-registry: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
