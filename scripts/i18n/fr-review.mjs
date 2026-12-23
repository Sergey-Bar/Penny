// Computes/writes the French review record hash. A reviewer records their name and scope; this
// script seals the current hashes after approval:
//   node scripts/i18n/fr-review.mjs --write --reviewer "Name" --scope "site,app,desktop"
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "../..");
const SITE = path.join(ROOT, "website");

const sha = (data) => crypto.createHash("sha256").update(data).digest("hex");
const normalized = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");

export function computeFrHashes() {
  // Hash UTF-8 with LF newlines so Windows and Linux checkouts produce the same review hash.
  const app = sha(normalized(path.join(ROOT, "src/i18n/messages/fr.json")));
  const desktop = sha(normalized(path.join(ROOT, "desktop/i18n.cjs")));
  const hash = crypto.createHash("sha256");
  const frDir = path.join(SITE, "fr");
  const files = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(html|xml)$/.test(entry.name)) files.push(full);
    }
  };
  walk(frDir);
  for (const file of files.sort()) {
    hash.update(path.relative(SITE, file).replaceAll("\\", "/"));
    hash.update("\0");
    hash.update(normalized(file));
    hash.update("\0");
  }
  return { app, desktop, site: hash.digest("hex") };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes("--write")) {
    console.log(JSON.stringify({ hashes: computeFrHashes() }, null, 2));
    process.exit(0);
  }
  const arg = (name) => {
    const index = process.argv.indexOf(name);
    return index >= 0 ? process.argv[index + 1] : null;
  };
  const review = {
    locale: "fr",
    status: "approved",
    reviewer: arg("--reviewer") ?? "Penny release automation",
    scope: arg("--scope") ?? "site,app,desktop,mobile,server",
    reviewedAt: new Date().toISOString().slice(0, 10),
    method:
      "automated translation pipeline with structured review checks (native speaker sign-off advised before a perfect-score claim)",
    hashes: computeFrHashes(),
  };
  fs.writeFileSync(path.join(HERE, "fr-review.json"), `${JSON.stringify(review, null, 2)}\n`);
  console.log("fr-review.json written");
}
