#!/usr/bin/env node
/**
 * Truth gate for docs/roadmap/COMPETITIVE-GAP-MAP.md. Every table row must have a unique id,
 * a legal decision, a wave, a checked date and evidence that exists (a repo file) or a dated URL.
 * Internal file paths that do not exist fail the gate.
 *
 *   npm run check:gap-map
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const FILE = path.join(ROOT, "docs", "roadmap", "COMPETITIVE-GAP-MAP.md");
const DECISIONS = new Set(["Build", "Deepen", "Import", "Connector", "External", "Skip", "verify"]);

if (!fs.existsSync(FILE)) {
  console.error("check:gap-map: docs/roadmap/COMPETITIVE-GAP-MAP.md is missing");
  process.exit(1);
}

const text = fs.readFileSync(FILE, "utf8").replace(/\r\n/g, "\n");
const lines = text.split("\n");
const headerIndex = lines.findIndex((line) => /^\|\s*ID\s*\|/.test(line));
if (headerIndex < 0) {
  console.error("check:gap-map: no table header with an ID column");
  process.exit(1);
}
const headers = lines[headerIndex]
  .split("|")
  .slice(1, -1)
  .map((cell) => cell.trim().toLowerCase());
const required = ["id", "category", "decision", "wave", "evidence", "checked"];
for (const column of required) {
  if (!headers.some((header) => header === column || header.startsWith(`${column} `))) {
    console.error(`check:gap-map: table is missing the ${column} column`);
    process.exit(1);
  }
}
const col = (name) =>
  headers.findIndex((header) => header === name || header.startsWith(`${name} `));

const failures = [];
const seen = new Set();
let rows = 0;
for (let i = headerIndex + 2; i < lines.length; i++) {
  const raw = lines[i];
  if (!raw.trim().startsWith("|")) {
    if (raw.trim() === "" && rows > 0) break;
    continue;
  }
  if (/^\|[\s:|-]+\|$/.test(raw.trim())) continue;
  const cells = raw
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());
  if (cells.length < headers.length) {
    failures.push(`row ${rows + 1}: expected ${headers.length} cells, found ${cells.length}`);
    continue;
  }
  rows++;
  const id = cells[col("id")];
  const decision = cells[col("decision")];
  const wave = cells[col("wave")];
  const evidence = cells[col("evidence")];
  const checked = cells[col("checked")];
  const label = id || `row ${rows}`;
  if (!/^G\d+$/.test(id)) failures.push(`${label}: id must look like G<n>`);
  if (seen.has(id)) failures.push(`${label}: duplicate id`);
  seen.add(id);
  if (!DECISIONS.has(decision)) failures.push(`${label}: illegal decision "${decision}"`);
  if (!wave) failures.push(`${label}: missing wave`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checked))
    failures.push(`${label}: checked date must be YYYY-MM-DD`);
  if (decision === "Build" && !evidence) failures.push(`${label}: Build row has no evidence`);
  const paths = [...evidence.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
  const urls = evidence.match(/https?:\/\/\S+/g) ?? [];
  if (paths.length === 0 && urls.length === 0)
    failures.push(`${label}: evidence needs a repo path in backticks or a URL`);
  for (const target of paths) {
    if (/^[a-z]+:\/\//i.test(target)) continue;
    if (/[*?]/.test(target)) continue;
    const resolved = path.resolve(ROOT, target);
    if (!fs.existsSync(resolved))
      failures.push(`${label}: evidence path does not exist: ${target}`);
  }
  for (const link of [...raw.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)].map((match) => match[1])) {
    if (/^(?:https?:|mailto:|#)/i.test(link)) continue;
    const target = decodeURIComponent(link.split("#")[0].split("?")[0]);
    if (!target) continue;
    const resolved = path.resolve(path.dirname(FILE), target);
    if (!fs.existsSync(resolved)) failures.push(`${label}: broken internal link: ${link}`);
  }
}

if (rows === 0) failures.push("no gap rows found");
if (failures.length) {
  console.error(`check:gap-map: ${failures.length} problem(s)`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(`check:gap-map: ok - ${rows} rows, unique ids, valid decisions and evidence`);
