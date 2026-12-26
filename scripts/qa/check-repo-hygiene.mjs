#!/usr/bin/env node
/** Tags, labels and owner hygiene that does not need a network call. */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { isReleaseTag } from "./lib/semver-tag.mjs";
import {
  mobileCiViolations,
  playwrightConfigViolations,
  playwrightVersionViolations,
} from "./lib/ci-contract.mjs";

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

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf8"));
const workflowDir = path.join(ROOT, ".github", "workflows");
const workflowText = fs
  .readdirSync(workflowDir)
  .filter((file) => /\.ya?ml$/.test(file))
  .map((file) => fs.readFileSync(path.join(workflowDir, file), "utf8"))
  .join("\n");
const configFiles = fs.readdirSync(ROOT).filter((file) => /^playwright.*\.config\.ts$/.test(file));
failures.push(...playwrightConfigViolations({ configFiles, scripts: pkg.scripts, workflowText }));
failures.push(...playwrightVersionViolations({ pkg, lock, workflowText }));

const mobileDir = path.join(ROOT, "mobile");
const mobileManifest = path.join(mobileDir, "package.json");
const mobilePkg = fs.existsSync(mobileManifest)
  ? JSON.parse(fs.readFileSync(mobileManifest, "utf8"))
  : null;
const mobileFiles = fs.existsSync(mobileDir)
  ? fs.readdirSync(mobileDir, { recursive: true }).map((file) => String(file).replaceAll("\\", "/"))
  : [];
failures.push(
  ...mobileCiViolations({
    mobilePkg,
    hasLockfile: fs.existsSync(path.join(mobileDir, "package-lock.json")),
    workflowText,
    hasTests:
      mobileFiles.some(
        (file) => !file.includes("node_modules/") && /\.(test|spec)\.[cm]?[jt]sx?$/.test(file),
      ) ||
      (fs.existsSync(path.join(ROOT, "tests")) &&
        fs
          .readdirSync(path.join(ROOT, "tests"))
          .some((file) => /^mobile.*\.(test|spec)\.[cm]?[jt]sx?$/.test(file))),
  }),
);

// Version claims in contributor-facing docs must move with package.json.
const version = String(pkg.version);
for (const [file, statement] of [
  ["ROADMAP.md", `**Version:** \`${version}\``],
  ["ROADMAP.he.md", `**גרסה:** \`${version}\``],
  ["README.md", `גרסת ה-release candidate הנוכחית היא \`${version}\``],
  ["README.en.md", `the current release candidate is \`${version}\``],
  ["docs/v3/status.md", `Current release candidate:** \`${version}\``],
]) {
  if (!fs.readFileSync(path.join(ROOT, file), "utf8").includes(statement))
    failures.push(`${file} has a stale version claim (expected: ${statement})`);
}

// Every public screenshot must be referenced by the PWA manifest, and vice versa.
const manifestSource = fs.readFileSync(path.join(ROOT, "src/app/manifest.ts"), "utf8");
const manifestShots = new Set(
  [...manifestSource.matchAll(/src: "(\/screenshots\/[^"]+)"/g)].map((match) =>
    match[1].split("/").pop(),
  ),
);
const publicShots = fs.existsSync(path.join(ROOT, "public/screenshots"))
  ? fs.readdirSync(path.join(ROOT, "public/screenshots")).filter((file) => !file.startsWith("."))
  : [];
for (const file of publicShots)
  if (!manifestShots.has(file))
    failures.push(`public/screenshots/${file} is not referenced by src/app/manifest.ts`);
for (const file of manifestShots)
  if (!publicShots.includes(file))
    failures.push(`src/app/manifest.ts references missing public/screenshots/${file}`);

// Large tracked binary assets need an explicit, documented exception.
const LARGE_BINARY_BYTES = 1_000_000;
const ALLOWED_LARGE_BINARIES = [
  /^website\/assets\/tour-(he|en)\.webm$/,
  /^docs\/video\/renders\/[^/]+\.webm$/,
];
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
for (const file of tracked) {
  if (
    !/\.(webm|mp4|mov|png|jpe?g|webp|gif|zip|gz|exe|dmg|pdf|woff2?|ttf|otf|wasm|ico)$/i.test(file)
  )
    continue;
  const full = path.join(ROOT, file);
  if (!fs.existsSync(full)) continue;
  const size = fs.statSync(full).size;
  if (size > LARGE_BINARY_BYTES && !ALLOWED_LARGE_BINARIES.some((pattern) => pattern.test(file)))
    failures.push(
      `${file} is a large tracked binary (${size} bytes) without a documented exception`,
    );
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(
  `repo hygiene: ${tags.length} semver tags, labels, CODEOWNERS, CI contracts, assets and version claims ok`,
);
