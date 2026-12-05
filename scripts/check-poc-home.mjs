// Fails if a homepage POC lost any content of its index page: website/poc-home.html against website/index.html,
// and the English twin website/en/poc-home.html against website/en/index.html, each with its own allowlist.
import { existsSync, readFileSync } from "node:fs";
import { applyAllowlist, diffParity } from "./lib/page-parity.mjs";

const read = (p) => readFileSync(p, "utf8");
const PAGES = [
  { lang: "he", base: "website/index.html", poc: "website/poc-home.html", allow: "./poc-home-parity-allow.json" },
  { lang: "en", base: "website/en/index.html", poc: "website/en/poc-home.html", allow: "./poc-home-parity-allow.en.json" },
];
let failedAny = false;
for (const { lang, base, poc, allow: allowFile } of PAGES) {
  for (const f of [base, poc]) {
    if (!existsSync(f)) {
      console.error(`file not found: ${f}`);
      process.exit(1);
    }
  }
  const allow = JSON.parse(read(new URL(allowFile, import.meta.url)));
  const { missing } = diffParity(read(base), read(poc));
  const failed = applyAllowlist(missing, allow);
  const allowed = missing.filter((m) => !failed.includes(m));
  console.log(`[${lang}] ${poc}`);
  if (allowed.length) {
    console.log("allowed:");
    for (const m of allowed) console.log(`  ${m.kind}: ${m.value} (${allow.find((a) => a.kind === m.kind && a.value === m.value).reason})`);
  }
  if (failed.length) {
    for (const m of failed) console.log(`${m.kind}: ${m.value}`);
    failedAny = true;
  } else console.log("OK");
}
if (failedAny) process.exit(1);
