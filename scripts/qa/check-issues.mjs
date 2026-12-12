#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");
const ledgerPath = resolve(root, "docs/qa/v2-issue-ledger.json");
const registerPath = resolve(root, "docs/roadmap/issues-2027.json");
const repo = process.env.PENNY_ISSUE_REPO || "Sergey-Bar/Penny";
const coverageOnly = process.argv.includes("--coverage-only");
const releaseIndex = process.argv.indexOf("--release");
const releaseMilestone = releaseIndex >= 0 ? process.argv[releaseIndex + 1] : null;
const strictClosure = process.argv.includes("--strict-closure");
const phaseEpicKeys = ["EPIC-P0", "EPIC-P1", "EPIC-P2", "EPIC-P3", "EPIC-P4", "EPIC-P5", "EPIC-P6"];

function fail(message) {
  console.error(`check:issues: ${message}`);
  process.exit(1);
}

if (releaseIndex >= 0 && !releaseMilestone)
  fail("--release requires a milestone, for example: --release v2.1");

/** A closed issue must carry a visible evidence section, not only a state change. */
function hasClosureEvidence(issue) {
  const body = typeof issue.body === "string" ? issue.body : "";
  return /(?:^|\n)#{1,6}\s*Closure evidence\b/i.test(body) || /<!--\s*closure-evidence/i.test(body);
}

let ledger;
try {
  ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));
} catch (error) {
  fail(`cannot read ${ledgerPath}: ${error.message}`);
}

let register = null;
if (existsSync(registerPath)) {
  try {
    register = JSON.parse(readFileSync(registerPath, "utf8"));
  } catch (error) {
    fail(`cannot read ${registerPath}: ${error.message}`);
  }
  if (!Array.isArray(register.issues)) fail("issues-2027 register must have an issues array");
  const ids = new Set();
  for (const issue of register.issues) {
    if (!issue.id || ids.has(issue.id))
      fail(`2027 register has a missing or duplicate id: ${issue.id}`);
    ids.add(issue.id);
    if (![0, 1, 2, 3, 4, 5, 6].includes(issue.phase)) fail(`2027 ${issue.id} has invalid phase`);
    if (!["P0", "P1", "P2", "P3"].includes(issue.priority))
      fail(`2027 ${issue.id} has invalid priority`);
    if (!["S", "M", "L"].includes(issue.size)) fail(`2027 ${issue.id} has invalid size`);
    if (!issue.milestone) fail(`2027 ${issue.id} has no milestone`);
  }
  if (register.counts?.total !== register.issues.length) {
    fail(
      `2027 register counts.total is ${register.counts?.total}, issues are ${register.issues.length}`,
    );
  }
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
  const suffix = register ? `, 2027 register ${register.issues.length} issues` : "";
  console.log(
    `check:issues: coverage ok — ${ledger.issues.length} historical issues${suffix}, ${numbers.size} unique, phases consistent`,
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
      "1000",
      "--json",
      "number,state,title,labels,milestone,body",
    ],
    { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
  );
  all = JSON.parse(output);
} catch (error) {
  fail(`cannot read GitHub issues for ${repo} (gh CLI, or set PENNY_ISSUE_REPO): ${error.message}`);
}

const live = new Map(all.map((issue) => [issue.number, issue]));
const open = all.filter((issue) => issue.state === "OPEN");
const allowedKeys = new Set();
if (register) {
  for (const issue of register.issues) allowedKeys.add(`roadmap:${issue.id}`);
  for (const key of phaseEpicKeys) allowedKeys.add(`roadmap:${key}`);
  allowedKeys.add("roadmap:INDEX");
}
const carriesRegisteredKey = (issue) =>
  (issue.labels || []).some((label) => allowedKeys.has(label.name));

const missingFromLedger = open.filter(
  (issue) => !numbers.has(issue.number) && !carriesRegisteredKey(issue),
);
if (missingFromLedger.length > 0) {
  fail(
    `open issues missing from a ledger or the 2027 register: ${missingFromLedger
      .map((i) => `#${i.number}`)
      .join(", ")}`,
  );
}

const stillOpen = ledger.issues.filter((issue) => live.get(issue.number)?.state !== "CLOSED");
const unknown = ledger.issues.filter((issue) => !live.has(issue.number));
if (unknown.length > 0) {
  fail(`ledger issues not found on GitHub: ${unknown.map((i) => `#${i.number}`).join(", ")}`);
}
if (stillOpen.length > 0) {
  const message = `${stillOpen.length} historical ledger issue(s) still open: ${stillOpen
    .map((i) => `#${i.number}`)
    .join(", ")}`;
  if (register) console.warn(`check:issues: warning — ${message} (archived backlog)`);
  else fail(message);
}

for (const issue of ledger.issues) {
  if (issue.status !== "closed") {
    const message = `ledger issue #${issue.number} is still marked ${issue.status}; update the ledger with evidence`;
    if (register) console.warn(`check:issues: warning — ${message}`);
    else fail(message);
  }
}

if (register) {
  const byKey = new Map();
  for (const issue of all) {
    for (const label of issue.labels || []) {
      if (!label.name.startsWith("roadmap:")) continue;
      const key = label.name.slice("roadmap:".length);
      if (!allowedKeys.has(label.name)) continue;
      byKey.set(key, [...(byKey.get(key) || []), issue]);
    }
  }
  const problems = [];
  const warnings = [];
  const registerIds = new Set(register.issues.map((issue) => issue.id));
  for (const issue of register.issues) {
    for (const canonical of issue.duplicateOf || []) {
      if (!registerIds.has(canonical)) {
        problems.push(`${issue.id} points at missing canonical issue ${canonical}`);
      }
    }
    const found = byKey.get(issue.id) || [];
    if (found.length !== 1) {
      problems.push(`${issue.id} has ${found.length} live issues (expected 1)`);
      continue;
    }
    const liveIssue = found[0];
    const isDuplicate = (issue.duplicateOf || []).length > 0;
    const isEpic = issue.id.startsWith("EPIC-");
    const inRelease = releaseMilestone !== null && issue.milestone === releaseMilestone;
    if (isDuplicate && liveIssue.state !== "CLOSED") {
      problems.push(`${issue.id} #${liveIssue.number} is a duplicate but not closed`);
    }
    // The register is a living backlog: an active gap may be open or closed. A release is the
    // stronger contract: every non-epic gap in that milestone must be closed with evidence.
    if (!isDuplicate && releaseMilestone && inRelease && !isEpic && liveIssue.state !== "CLOSED") {
      problems.push(
        `${issue.id} #${liveIssue.number} is open in milestone ${releaseMilestone}; close it with evidence before the release`,
      );
    }
    if (!isDuplicate && liveIssue.state === "CLOSED" && !hasClosureEvidence(liveIssue)) {
      const message = `${issue.id} #${liveIssue.number} is closed without a "Closure evidence" section`;
      if (strictClosure) problems.push(message);
      else if (releaseMilestone && inRelease) warnings.push(message);
    }
    const names = new Set((liveIssue.labels || []).map((label) => label.name));
    for (const required of [
      `priority:${issue.priority}`,
      `phase:${issue.phase}`,
      `size:${issue.size}`,
    ]) {
      if (!names.has(required))
        problems.push(`${issue.id} #${liveIssue.number} is missing ${required}`);
    }
    if (isDuplicate && !names.has("duplicate")) {
      problems.push(`${issue.id} #${liveIssue.number} is a duplicate without the duplicate label`);
    }
    if (liveIssue.milestone?.title !== issue.milestone) {
      problems.push(
        `${issue.id} #${liveIssue.number} milestone is ${liveIssue.milestone?.title || "none"}, expected ${issue.milestone}`,
      );
    }
  }
  for (const key of phaseEpicKeys) {
    const found = byKey.get(key) || [];
    // The epics may close with the tracker; the register still requires exactly one live mirror
    // per phase epic. A release gate checks the child issues, not the epic state.
    if (found.length !== 1) problems.push(`${key} has ${found.length} live epics (expected 1)`);
  }
  if (problems.length > 0) {
    fail(`2027 register mismatch:\n- ${problems.slice(0, 20).join("\n- ")}`);
  }
  if (warnings.length > 0) {
    console.warn(
      `check:issues: warnings (use --strict-closure to fail):\n- ${warnings.slice(0, 20).join("\n- ")}`,
    );
  }
  const suffix = releaseMilestone ? `; release ${releaseMilestone} has no open non-epic issue` : "";
  console.log(
    `check:issues: ok — ${ledger.issues.length} historical issues mirrored, 2027 register ${register.issues.length} issues and ${phaseEpicKeys.length} epics mirrored; ${open.length} open issues are registered or historical${suffix}`,
  );
} else {
  console.log(
    `check:issues: ok — GitHub has 0 open issues and all ${ledger.issues.length} are closed`,
  );
}
