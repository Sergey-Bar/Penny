#!/usr/bin/env node
/**
 * Docs gate: every relative file link in the repository docs resolves. External URLs and anchors
 * are out of scope; a missing local file is a broken contributor path.
 *
 *   npm run check:docs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const FILES = [
  "README.md",
  "README.en.md",
  "CONTRIBUTING.md",
  "CONTRIBUTING.en.md",
  "SECURITY.md",
  "SUPPORT.md",
  "GOVERNANCE.md",
  "ROADMAP.md",
  "ROADMAP.he.md",
  "CHANGELOG.md",
];
const DIRS = ["docs", "qa"];
const EXTENSIONS = [".md", ".markdown"];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".next", "coverage", "test-results"].includes(entry.name)) continue;
      walk(full, out);
    } else if (EXTENSIONS.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

const files = [
  ...FILES.map((file) => path.join(ROOT, file)).filter((file) => fs.existsSync(file)),
  ...DIRS.flatMap((dir) => walk(path.join(ROOT, dir))),
];

const failures = [];
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const link = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g;
  let match;
  while ((match = link.exec(source))) {
    const target = match[1];
    if (/^(?:https?:|mailto:|tel:|#|data:)/i.test(target)) continue;
    if (target.startsWith("{")) continue;
    const bare = decodeURIComponent(target.split("#")[0].split("?")[0]);
    if (!bare) continue;
    const resolved = path.resolve(path.dirname(file), bare);
    if (!fs.existsSync(resolved)) {
      failures.push(`${path.relative(ROOT, file).replace(/\\/g, "/")} -> ${target}`);
    }
  }
}

if (failures.length) {
  console.error(`check:docs: ${failures.length} broken local link(s)`);
  for (const failure of failures.slice(0, 30)) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(`check:docs: ok - ${files.length} docs, every local link resolves`);
