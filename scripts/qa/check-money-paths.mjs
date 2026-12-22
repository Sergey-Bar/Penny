#!/usr/bin/env node
/**
 * Money-path gate: the golden cases for FX, signs, import classification, duplicates and integrity.
 * It fails when a legacy fallback such as a 1:1 FX rate sneaks back in, then runs the golden tests.
 */
import fs from "node:fs";
import path from "node:path";
import { finishGate, ROOT } from "./gate-runner.mjs";

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const problems = [];

const fx = read("src/lib/fx-convert.ts");
if (!fx.includes("missingRate")) problems.push("fx-convert.ts no longer reports missingRate");
if (!/return null/.test(fx)) problems.push("fx-convert.ts has no null result for a missing rate");
if (/\b(rate|fxRate)\s*(\?\?|\|\|)\s*1\b/.test(fx))
  problems.push("fx-convert.ts guesses a 1:1 rate when the rate is missing");
if (!/convertToIls/.test(fx) || !/normalizeCharge/.test(fx))
  problems.push("fx-convert.ts is missing convertToIls or normalizeCharge");

for (const rel of [
  "src/lib/import/classify.ts",
  "src/lib/import/dedupe.ts",
  "docs/v3/money-contract.md",
  "tests/fx-convert.test.ts",
  "tests/import-classify.test.ts",
  "tests/import-dedupe.test.ts",
  "tests/data-integrity-scenarios.test.ts",
])
  if (!fs.existsSync(path.join(ROOT, rel))) problems.push(`${rel} is missing`);

finishGate("check:money-paths", problems, [
  "tests/fx-convert.test.ts",
  "tests/money-contract.test.ts",
  "tests/money-contract-exact.test.ts",
  "tests/money-signs.test.ts",
  "tests/import-classify.test.ts",
  "tests/import-classify-exact.test.ts",
  "tests/import-dedupe.test.ts",
  "tests/import-dedupe-exact.test.ts",
  "tests/import-dedupe-boundaries.test.ts",
  "tests/import-corpus.test.ts",
  "tests/import-scale.test.ts",
  "tests/data-integrity-scenarios.test.ts",
]);
