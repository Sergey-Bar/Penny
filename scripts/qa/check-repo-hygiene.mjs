#!/usr/bin/env node
/** Tags, labels and owner hygiene that does not need a network call. */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { isReleaseTag } from "./lib/semver-tag.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const failures = [];

const tags = execFileSync("git", ["tag"], { cwd: ROOT, encoding: "utf8" })
  .split(/\r?\n/)
  .filter(Boolean);
for (const tag of tags) {
  if (!isReleaseTag(tag)) failures.push(`tag ${tag} is not semver (vX.Y.Z or vX.Y.Z-rc.N)`);
}

const labels = fs.readFileSync(path.join(ROOT, ".github/labels.yml"), "utf8");
for (const required of [
  "good first issue",
  "priority: p0",
  "priority: p1",
  "phase: 0",
  "phase: 6",
  "status: blocked",
  "needs-repro",
]) {
  if (!labels.includes(`name: "${required}"`)) failures.push(`missing label ${required}`);
}

const owners = fs.readFileSync(path.join(ROOT, ".github/CODEOWNERS"), "utf8");
for (const required of ["/src/server/db/", "/src/lib/money", "/.github/"]) {
  if (!owners.includes(required)) failures.push(`CODEOWNERS does not cover ${required}`);
}

if (fs.existsSync(path.join(ROOT, ".DS_Store"))) failures.push("tracked .DS_Store");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`repo hygiene: ${tags.length} semver tags, labels and CODEOWNERS present`);
