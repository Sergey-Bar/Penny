#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Phase 0 gate: decisions, inventory, threat model, upgrade spec, review register, team plan.
 * Every check is a file and a heading or a fact in the generated inventory, not a promise.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const errors = [];
const checked = [];

function read(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    errors.push(`missing ${rel}`);
    return "";
  }
  return fs.readFileSync(full, "utf8");
}

function expect(rel, needles) {
  const text = read(rel);
  for (const needle of needles) {
    if (!text.includes(needle)) errors.push(`${rel} is missing: ${needle}`);
  }
  checked.push(rel);
}

const adrs = [
  "docs/adr/0004-postgresql-17-primary.md",
  "docs/adr/0005-distribution-profiles.md",
  "docs/adr/0006-pg-boss-jobs.md",
  "docs/adr/0007-monorepo-lite.md",
  "docs/adr/0008-encryption-and-keys.md",
];
for (const adr of adrs)
  expect(adr, ["Status: Accepted", "Date: 2026-12-13", "## Decision", "## Consequences"]);

expect("docs/v3/inventory.md", ["## Counts", "## Tables", "## API surface", "## Screen surface"]);
expect("docs/v3/threat-model.md", [
  "## 1. Assets",
  "## 3. Trust boundaries",
  "## 4. STRIDE review",
  "## 5. Migration-specific threats",
  "## 10. Residual risks and owners",
]);
expect("docs/v3/upgrade-wizard.md", [
  "## 2. State machine",
  "preflight",
  "backup",
  "prepare",
  "copy",
  "verify",
  "cutover",
  "wake",
  "done",
  "rollback",
  "## 9. Acceptance gate",
]);
expect("docs/v3/reference-review.md", [
  "## 1. Licence and clean-room statement",
  "## 2. Adopted patterns",
  "## 3. Adopted carefully",
  "## 4. Rejected",
]);
expect("docs/v3/team-plan.md", [
  "## 1. Roles",
  "## 2. Phase ownership",
  "## 3. RACI by workstream",
]);
expect("docs/v3/phase-0.md", ["Phase 0 gate", "Status: Green"]);

const inventoryRel = "qa/reports/v3-inventory.json";
if (!fs.existsSync(path.join(ROOT, inventoryRel))) {
  errors.push(`missing ${inventoryRel}`);
} else {
  const inventory = JSON.parse(fs.readFileSync(path.join(ROOT, inventoryRel), "utf8"));
  const facts = [
    ["migrations >= 130", inventory.migrations >= 130],
    ["tables >= 100", inventory.schema?.tables?.length >= 100],
    ["API routes >= 100", inventory.api?.routeCount >= 100],
    ["pages >= 100", inventory.pages?.pageCount >= 100],
    ["views >= 4", inventory.schema?.views?.length >= 4],
    ["triggers >= 8", inventory.schema?.triggers?.length >= 8],
  ];
  for (const [label, ok] of facts) {
    if (!ok) errors.push(`inventory: ${label} is false`);
  }
  checked.push(inventoryRel);
}

const forbidden = [/moneymatter/i, /letehaha/i, /money\s+matter/i];
for (const rel of [
  ...adrs,
  "docs/v3/inventory.md",
  "docs/v3/threat-model.md",
  "docs/v3/upgrade-wizard.md",
  "docs/v3/reference-review.md",
  "docs/v3/team-plan.md",
  "docs/v3/phase-0.md",
]) {
  const text = read(rel);
  for (const pattern of forbidden) {
    if (pattern.test(text))
      errors.push(`${rel} contains a forbidden reference-product name: ${pattern}`);
  }
}

if (errors.length > 0) {
  console.error("check:v3:phase0: failed");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`check:v3:phase0: ok — ${checked.length} artifacts`);
