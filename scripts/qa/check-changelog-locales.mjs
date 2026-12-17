#!/usr/bin/env node
/**
 * Localized release-note guard.
 *
 * The canonical changelog is CHANGELOG.md. The Hebrew and Russian files translate the latest release
 * heading and summary; this gate keeps them in step with package.json so a release cannot ship with a
 * stale or missing localized note.
 *
 * Run after a version bump:  npm run check:changelog
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const version = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const files = ["CHANGELOG.md", "CHANGELOG.he.md", "CHANGELOG.ru.md"];
const problems = [];
for (const file of files) {
  const text = fs.readFileSync(path.join(ROOT, file), "utf8");
  if (!text.includes(`## [${version}]`))
    problems.push(`${file}: no "## [${version}]" heading (latest package.json version)`);
}
if (problems.length) {
  for (const problem of problems) console.error(`check:changelog: ${problem}`);
  process.exit(1);
}
console.log(
  `check:changelog: ${version} is present in the canonical, Hebrew and Russian changelogs.`,
);
