#!/usr/bin/env node
/**
 * Every file under public/ must be referenced by source, docs, e2e or a manifest. Provider and
 * merchant logos are referenced by their domain name, not a literal path, so the basename is the
 * reference key.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PUBLIC = path.join(ROOT, "public");
const SOURCES = ["src", "docs", "e2e", "scripts", "tests", "README.md", "package.json", ".github"];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules") continue;
      walk(full, out);
    } else out.push(full);
  }
  return out;
}

function walkSource(file, out = []) {
  if (!fs.existsSync(file)) return out;
  if (fs.statSync(file).isFile()) return [file];
  return walk(file, out);
}

const haystack = SOURCES.flatMap((rel) => walkSource(path.join(ROOT, rel)))
  .filter((file) => /\.(ts|tsx|js|mjs|json|md|yml|yaml|css|html)$/.test(file))
  .map((file) => fs.readFileSync(file, "utf8"))
  .join("\n");

const failures = [];
for (const file of walk(PUBLIC)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  const name = path.basename(file);
  const key = name.replace(/\.[^.]+$/, "");
  const referenced =
    haystack.includes(rel) ||
    haystack.includes(`/${rel.slice("public/".length)}`) ||
    haystack.includes(name) ||
    haystack.includes(`/${name}`) ||
    haystack.includes(key);
  if (!referenced) failures.push(rel);
}

if (failures.length) {
  console.error(`unreferenced public assets:\n${failures.sort().join("\n")}`);
  process.exit(1);
}
console.log(`assets: ${walk(PUBLIC).length} public files, all referenced`);
