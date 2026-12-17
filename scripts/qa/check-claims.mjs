#!/usr/bin/env node
/**
 * High-risk claim gate for the built website.
 *
 * Scans every generated page for wording the project must not use without qualification
 * ("anonymous" for the install ID, "bank-grade", "end-to-end encrypted", "GDPR compliant",
 * "guaranteed", "risk-free", "open banking provider", "financial advisor", and close variants).
 * A match is allowed when the same sentence negates it ("not a licensed financial service",
 * "we never sell", "אינו", "לא", "не", "без") or when the page carries a justified
 * `<!-- claim-ok: reason -->` marker.
 *
 * Run after `npm run site:build`:  npm run check:claims
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SITE = path.join(ROOT, "website");

const RULES = [
  {
    name: "anonymous for the install ID",
    re: /\banonymous\b/gi,
    allow: /semi-anonymous|pseudonymous/i,
  },
  { name: "אנונימי for the install ID", re: /אנונימי/g, allow: /למחצה/ },
  { name: "bank-grade", re: /\bbank[-\s]?grade\b/gi },
  { name: "military-grade", re: /\bmilitary[-\s]?grade\b/gi },
  { name: "end-to-end encrypted", re: /\bend[-\s]to[-\s]end\b[^.]{0,20}\bencrypt/gi },
  { name: "GDPR compliant", re: /\bGDPR[-\s]?compliant\b/gi },
  {
    name: "ISO 27001 certification",
    re: /\bISO[-\s]?27001\b/gi,
    allow: /not|no |never|אין|לא|не /i,
  },
  { name: "certified compliant", re: /\bcertified\b[^.]{0,20}\b(compliant|secure|GDPR)\b/gi },
  { name: "guaranteed returns", re: /\bguarantee(d)?\b[^.]{0,20}\b(returns?|profit|results?)\b/gi },
  { name: "risk-free", re: /\brisk[-\s]?free\b/gi },
  { name: "100% accurate", re: /\b100\s?%\s?(accurate|correct|safe)\b/gi },
  { name: "we keep your money safe", re: /\bwe (keep|protect) your (money|funds) safe\b/gi },
  { name: "your money is insured", re: /\byour (money|funds) (is|are) insured\b/gi },
  // These are only risky when said about Penny itself; competitor copy and "consult a licensed adviser" are fine.
  {
    name: "Penny as an open banking provider",
    re: /\bopen[-\s]?banking provider\b/gi,
    aboutPenny: true,
  },
  {
    name: "Penny as a licensed service",
    re: /\b(Penny|we|our project)\b[^.]{0,40}\b(licensed|regulated)\b/gi,
    allow: /not|no |never|without|forbidden|presenting|אינו|לא|не |без/i,
  },
  {
    name: "financial advisor",
    re: /\b(Penny|we)\b[^.]{0,30}\b(financial advisor|portfolio manager)\b/gi,
  },
];

const NEGATORS =
  /\b(not|no|never|without|cannot|isn't|aren't|doesn't|do not|does not|none|nothing)\b|אינו|אינה|אין|לא|אף|בלי|не|нет|без|никогда/i;
const MARKER = /<!--\s*claim-ok:\s*\S+/i;

const htmlFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["assets", "demo"].includes(entry.name) || entry.name.startsWith(".")) return [];
      return htmlFiles(full);
    }
    return entry.name.endsWith(".html") ? [full] : [];
  });

const textOf = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script[^>]*>/gi, " ")
    .replace(/<style[\s\S]*?<\/style[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ");

const sentences = (text) => text.split(/(?<=[.!?])\s+|\n+/).filter(Boolean);

const problems = [];
for (const file of htmlFiles(SITE)) {
  const html = fs.readFileSync(file, "utf8");
  if (MARKER.test(html)) continue;
  const rel = path.relative(SITE, file).replaceAll("\\", "/");
  for (const sentence of sentences(textOf(html))) {
    for (const rule of RULES) {
      rule.re.lastIndex = 0;
      const match = rule.re.exec(sentence);
      if (!match) continue;
      if (rule.aboutPenny && !/\b(Penny|we|our)\b/i.test(sentence)) continue;
      if (rule.allow?.test(sentence) || NEGATORS.test(sentence)) continue;
      problems.push(`${rel}: "${rule.name}" in: ${sentence.slice(0, 180).trim()}`);
      break;
    }
  }
}

if (problems.length) {
  for (const problem of problems) console.error(`check:claims: ${problem}`);
  console.error(
    `check:claims: ${problems.length} high-risk claim(s). Qualify the sentence, or add <!-- claim-ok: reason --> with a justification.`,
  );
  process.exit(1);
}
console.log(
  `check:claims: no unqualified high-risk claims across ${htmlFiles(SITE).length} HTML pages.`,
);
