#!/usr/bin/env node
/**
 * P-17 gate: the AI provider layer stays local-first and allowlisted.
 *
 * Runs the provider factory/parse/extra suites together, so a new provider without a local
 * fallback or a parse contract fails here.
 *
 *   npm run check:ai-providers
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "ai-providers",
  file: [
    "tests/ai-providers-v2.test.ts",
    "tests/ai-provider-parse.test.ts",
    "tests/ai-providers-extra.test.ts",
  ],
  minTests: 20,
  describe: "check:ai-providers",
});

if (!result.ok) {
  console.error(`check:ai-providers: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
