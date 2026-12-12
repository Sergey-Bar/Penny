#!/usr/bin/env node
/**
 * Wave 6 guard: the external evidence packs exist and never claim a result they do not have.
 *
 * The ten external issues cannot be closed from the repository. This gate keeps their packs
 * present, keeps the register and the pack agreeing, and refuses a `collected` status without a
 * redacted summary and a fully checked pack. It never requires the human artefacts themselves,
 * so the gate is green while the work is honestly still open.
 *
 *   npm run check:external-evidence
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DIR = path.join(ROOT, "docs", "qa", "evidence", "external");
const INDEX = path.join(DIR, "index.json");
const REPORT = path.join(ROOT, "qa", "reports", "external-evidence.json");
const REQUIRED = [
  "MKT-01",
  "MKT-02",
  "MKT-03",
  "MKT-04",
  "MKT-07",
  "SEC-04",
  "DOC-08",
  "PLAT-02",
  "IN-02",
  "DOC-04",
];

const violations = [];
let index;
try {
  index = JSON.parse(fs.readFileSync(INDEX, "utf8"));
} catch (error) {
  console.error(`check:external-evidence: cannot read ${INDEX}: ${error.message}`);
  process.exit(1);
}

const ids = new Set();
for (const item of index.items ?? []) {
  ids.add(item.id);
  const pack = path.join(DIR, item.pack);
  if (!fs.existsSync(pack)) {
    violations.push(`${item.id}: pack ${item.pack} is missing`);
    continue;
  }
  const source = fs.readFileSync(pack, "utf8");
  if (!source.includes(item.id)) violations.push(`${item.id}: ${item.pack} does not name the id`);
  if (item.status !== "open" && item.status !== "collected")
    violations.push(`${item.id}: status must be open or collected, got ${item.status}`);
  if (item.status === "collected") {
    const summary = path.join(DIR, item.artifacts, "summary.md");
    if (!fs.existsSync(summary))
      violations.push(`${item.id}: collected without ${path.relative(ROOT, summary)}`);
    if (/^\s*-\s\[\s\]/m.test(source))
      violations.push(`${item.id}: collected while the pack still has unchecked items`);
  }
}
for (const id of REQUIRED) if (!ids.has(id)) violations.push(`${id}: missing from index.json`);

const report = {
  version: 1,
  kind: "external-evidence",
  generatedAt: new Date().toISOString(),
  packs: index.items?.length ?? 0,
  required: REQUIRED.length,
  open: (index.items ?? []).filter((item) => item.status === "open").length,
  collected: (index.items ?? []).filter((item) => item.status === "collected").length,
  violations,
  ok: violations.length === 0,
};
fs.mkdirSync(path.dirname(REPORT), { recursive: true });
fs.writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);

console.log(
  `check:external-evidence: ${report.packs} packs, ${report.open} open, ${report.collected} collected`,
);
for (const violation of violations) console.log(`  ${violation}`);
if (!report.ok) process.exit(1);
