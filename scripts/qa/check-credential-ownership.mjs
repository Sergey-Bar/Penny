#!/usr/bin/env node
/**
 * HH-11/HH-19 gate: credential ownership and explicit shares.
 *
 * The proof is the test file, so the gate cannot drift from the assertions: legacy rows stay
 * workspace-owned and shared, a new credential gets its owner and private default, and a member
 * sees shared, legacy and own credentials but not another member's private one.
 *
 *   npm run check:credential-ownership
 */
import path from "node:path";
import { runVitestGate } from "./vitest-gate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const result = runVitestGate({
  root: ROOT,
  kind: "credential-ownership",
  file: "tests/credential-ownership.test.ts",
  minTests: 4,
  describe: "check:credential-ownership",
});

if (!result.ok) {
  console.error(`check:credential-ownership: ${result.message}`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(result.message);
