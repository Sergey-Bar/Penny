#!/usr/bin/env node
// Normalises every generated page to the one canonical installer download location. This is the
// last step of `npm run site:build`: no page may link a direct release asset URL, a versioned
// installer name or a checksum file URL. All download actions point to the fixed release page.
import fs from "node:fs";
import path from "node:path";
import { canonicalInstallerPageUrl } from "../release/assets.mjs";

const SITE = path.resolve(import.meta.dirname, "../../website");
const CANONICAL = canonicalInstallerPageUrl();
const DIRECT =
  /https:\/\/github\.com\/Sergey-Bar\/Penny\/releases\/(?:latest\/)?download\/(?:Penny-Installer-[A-Za-z0-9._-]+|SHA256SUMS(?:\.txt)?(?:\.sig)?)/g;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith(".html")) out.push(full);
  }
  return out;
}

let changed = 0;
for (const file of walk(SITE)) {
  let html = fs.readFileSync(file, "utf8");
  const next = html.replace(DIRECT, CANONICAL);
  if (next !== html) {
    const crlf = html.includes("\r\n");
    fs.writeFileSync(file, crlf ? next.replace(/\r?\n/g, "\r\n") : next);
    changed += 1;
  }
}
console.log(`canonicalize-downloads: ${changed} pages updated to ${CANONICAL}`);
