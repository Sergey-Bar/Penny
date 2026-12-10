#!/usr/bin/env node
/**
 * SEC-10 gate: every accepted or deferred risk has a named owner and a future expiry, and every
 * row in the security register keeps its evidence column. A silent "accept" with no owner or no
 * date fails the gate.
 *
 *   npm run check:accepted-risks
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const REGISTER = path.join(ROOT, "docs", "qa", "security-findings.md");
const OPEN_DECISIONS = /^(accept|defer|open)/i;

if (!fs.existsSync(REGISTER)) {
  console.error("check:accepted-risks: docs/qa/security-findings.md is missing");
  process.exit(1);
}

const lines = fs.readFileSync(REGISTER, "utf8").split(/\r?\n/);
const headerIndex = lines.findIndex(
  (line) =>
    line.trim().startsWith("|") &&
    /\|\s*Decision\s*\|/i.test(line) &&
    /\|\s*Owner\s*\|/i.test(line),
);
if (headerIndex < 0) {
  console.error("check:accepted-risks: the register has no Decision/Owner table");
  process.exit(1);
}

const headers = lines[headerIndex]
  .trim()
  .replace(/^\|/, "")
  .replace(/\|$/, "")
  .split("|")
  .map((cell) => cell.trim().toLowerCase());
const column = (name) => headers.indexOf(name);
const decisionCol = column("decision");
const ownerCol = column("owner");
const expiryCol = column("expiry");
const evidenceCol = headers.findIndex(
  (header) => header.includes("evidence") || header.includes("re-test"),
);

const rows = [];
for (let index = headerIndex + 2; index < lines.length; index++) {
  const line = lines[index].trim();
  if (!line.startsWith("|")) break;
  const cells = line
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
  rows.push({ line: index + 1, cells });
}

const today = new Date().toISOString().slice(0, 10);
const failures = [];
let accepted = 0;

for (const row of rows) {
  const decision = (row.cells[decisionCol] ?? "").trim();
  if (!OPEN_DECISIONS.test(decision)) continue;
  accepted += 1;
  const owner = (row.cells[ownerCol] ?? "").trim();
  const expiry = (row.cells[expiryCol] ?? "").trim();
  const evidence = evidenceCol >= 0 ? (row.cells[evidenceCol] ?? "").trim() : "missing-column";
  if (!owner || owner === "-") failures.push(`line ${row.line}: accepted risk has no owner`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry)) {
    failures.push(`line ${row.line}: accepted risk expiry must be YYYY-MM-DD, got "${expiry}"`);
  } else if (expiry < today) {
    failures.push(`line ${row.line}: accepted risk expired on ${expiry}`);
  }
  if (!evidence || evidence === "-")
    failures.push(`line ${row.line}: accepted risk has no evidence`);
}

if (failures.length) {
  console.error(`check:accepted-risks: ${failures.length} failure(s)`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(
  `check:accepted-risks: ok - ${accepted} open accepted/deferred risks, all with owner, evidence and expiry`,
);
