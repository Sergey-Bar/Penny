#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");
const ledgerPath = resolve(root, "docs/qa/v2-issue-ledger.json");
const repo = process.env.PENNY_ISSUE_REPO || "Sergey-Bar/Penny";
const coverageOnly = process.argv.includes("--coverage-only");

function fail(message) {
  console.error(`check:issues: ${message}`);
  process.exit(1);
}

let ledger;
try {
  ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));
} catch (error) {
  fail(`cannot read ${ledgerPath}: ${error.message}`);
}

if (ledger.release !== "2.0.0") fail(`ledger release is ${ledger.release}, expected 2.0.0`);
if (!Array.isArray(ledger.issues)) fail("ledger.issues must be an array");
if (ledger.total !== ledger.issues.length) {
  fail(`ledger.total is ${ledger.total}, but the issue list has ${ledger.issues.length}`);
}

const numbers = new Set();
for (const issue of ledger.issues) {
  if (!Number.isInteger(issue.number)) fail(`invalid issue number: ${JSON.stringify(issue)}`);
  if (numbers.has(issue.number)) fail(`duplicate ledger issue #${issue.number}`);
  numbers.add(issue.number);
  if (!issue.title) fail(`ledger issue #${issue.number} has no title`);
  if (![1, 2, 3, 4, 5, 6].includes(issue.phase)) {
    fail(`ledger issue #${issue.number} has invalid phase ${issue.phase}`);
  }
  if (!["open", "closed"].includes(issue.status)) {
    fail(`ledger issue #${issue.number} has invalid status ${issue.status}`);
  }
  if (issue.status === "closed" && !issue.closure) {
    fail(`ledger issue #${issue.number} is closed without closure evidence`);
  }
}

if (ledger.issues.length !== 132) {
  fail(`ledger has ${ledger.issues.length} issues, expected 132`);
}
for (const [phase, meta] of Object.entries(ledger.phases || {})) {
  const count = ledger.issues.filter((issue) => String(issue.phase) === phase).length;
  if (count !== meta.count) fail(`phase ${phase} has ${count} issues, ledger says ${meta.count}`);
}

if (coverageOnly) {
  console.log(
    `check:issues: coverage ok — ${ledger.issues.length} issues, ${numbers.size} unique, phases consistent`,
  );
  process.exit(0);
}

let all;
try {
  const output = execFileSync(
    "gh",
    [
      "issue",
      "list",
      "--repo",
      repo,
      "--state",
      "all",
      "--limit",
      "500",
      "--json",
      "number,state,title",
    ],
    { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
  );
  all = JSON.parse(output);
} catch (error) {
  fail(`cannot read GitHub issues for ${repo} (gh CLI, or set PENNY_ISSUE_REPO): ${error.message}`);
}

const live = new Map(all.map((issue) => [issue.number, issue]));
const open = all.filter((issue) => issue.state === "OPEN");
const missingFromLedger = open.filter((issue) => !numbers.has(issue.number));
if (missingFromLedger.length > 0) {
  fail(
    `open issues missing from the ledger: ${missingFromLedger.map((i) => `#${i.number}`).join(", ")}`,
  );
}

const stillOpen = ledger.issues.filter((issue) => live.get(issue.number)?.state !== "CLOSED");
const unknown = ledger.issues.filter((issue) => !live.has(issue.number));
if (unknown.length > 0) {
  fail(`ledger issues not found on GitHub: ${unknown.map((i) => `#${i.number}`).join(", ")}`);
}
if (stillOpen.length > 0) {
  fail(
    `${stillOpen.length} ledger issue(s) still open: ${stillOpen.map((i) => `#${i.number}`).join(", ")}`,
  );
}

for (const issue of ledger.issues) {
  if (issue.status !== "closed") {
    fail(
      `ledger issue #${issue.number} is still marked ${issue.status}; update the ledger with evidence`,
    );
  }
}

console.log(
  `check:issues: ok — GitHub has 0 open issues and all ${ledger.issues.length} are closed`,
);
