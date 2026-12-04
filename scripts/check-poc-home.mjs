// Fails if website/poc-home.html lost any content of website/index.html.
import { existsSync, readFileSync } from "node:fs";
import { applyAllowlist, diffParity } from "./lib/page-parity.mjs";

const read = (p) => readFileSync(p, "utf8");
for (const f of ["website/index.html", "website/poc-home.html"]) {
  if (!existsSync(f)) {
    console.error(`file not found: ${f}`);
    process.exit(1);
  }
}
const allow = JSON.parse(read(new URL("./poc-home-parity-allow.json", import.meta.url)));
const { missing } = diffParity(read("website/index.html"), read("website/poc-home.html"));
const failed = applyAllowlist(missing, allow);
const allowed = missing.filter((m) => !failed.includes(m));
if (allowed.length) {
  console.log("allowed:");
  for (const m of allowed) console.log(`  ${m.kind}: ${m.value} (${allow.find((a) => a.kind === m.kind && a.value === m.value).reason})`);
}
if (failed.length) {
  for (const m of failed) console.log(`${m.kind}: ${m.value}`);
  process.exit(1);
}
console.log("OK");
