#!/usr/bin/env node
/**
 * Legal/trust page contract.
 *
 * Every Tier-1 page exists in Hebrew, English, Russian and French. Each one is indexable, self-canonical,
 * declares he/en/ru/fr and x-default, carries JSON-LD with a dateModified, shows a visible update date
 * and version, links the trust center, and appears in the sitemap. The main site footer links the
 * trust center on every top-level page.
 *
 * Run after `npm run site:build`:  npm run check:legal
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SITE = path.join(ROOT, "website");
const ORIGIN = "https://sergey-bar.github.io/Penny/";
const REQUIRED = [
  "trust",
  "privacy",
  "cookies",
  "terms",
  "disclaimer",
  "risk",
  "security",
  "privacy-security",
  "accessibility",
  "privacy-rights",
  "subprocessors",
  "licenses",
  "about",
  "contact",
  "status",
  "pricing",
  "verify",
  "whats-new",
  "roadmap",
];
const LANGS = { he: "", en: "en/", ru: "ru/", fr: "fr/" };
const problems = [];
const read = (rel) => fs.readFileSync(path.join(SITE, rel), "utf8");

for (const slug of REQUIRED) {
  for (const dir of Object.values(LANGS)) {
    const rel = `${dir}${slug}.html`;
    const full = path.join(SITE, rel);
    if (!fs.existsSync(full)) {
      problems.push(`${rel}: missing`);
      continue;
    }
    const html = read(rel);
    const url = `${ORIGIN}${dir}${slug}.html`;
    if (!/<h1[ >]/.test(html)) problems.push(`${rel}: no h1`);
    if (/name="robots"[^>]*noindex/.test(html)) problems.push(`${rel}: noindex`);
    if (!html.includes(`<link rel="canonical" href="${url}">`))
      problems.push(`${rel}: canonical is not ${url}`);
    const og = html.match(/property="og:image" content="([^"]+)"/)?.[1] ?? "";
    if (!og.startsWith(ORIGIN) || !fs.existsSync(path.join(SITE, og.slice(ORIGIN.length))))
      problems.push(`${rel}: og:image is missing`);
    for (const hreflang of ["he", "en", "ru", "fr", "x-default"])
      if (!html.includes(`hreflang="${hreflang}"`))
        problems.push(`${rel}: no hreflang=${hreflang}`);
    if (!html.includes(`"@type":"${"WebPage"}"`) && !html.includes('"@type":"CollectionPage"'))
      problems.push(`${rel}: no WebPage JSON-LD`);
    if (!html.includes('"dateModified"')) problems.push(`${rel}: no dateModified`);
    if (!/<time datetime="\d{4}-\d{2}-\d{2}">/.test(html)) problems.push(`${rel}: no visible date`);
    if (
      !/Version\s*:\s*[\d.]+|גרסה\s*:\s*[\d.]+|Версия\s*:\s*[\d.]+|Version\s*:\s*[\d.]+/.test(html)
    )
      problems.push(`${rel}: no visible version`);
    if (!html.includes('href="trust.html"')) problems.push(`${rel}: no trust-center link`);
    const sitemap = read("sitemap.xml");
    if (!sitemap.includes(`<loc>${url}</loc>`)) problems.push(`${rel}: not in sitemap`);
  }
}

// The main footer links the trust center on every top-level page except the 404 and the token file,
// and the calculator pages link it one level up.
for (const dir of [
  "",
  "en/",
  "ru/",
  "fr/",
  "calculators/",
  "en/calculators/",
  "ru/calculators/",
  "fr/calculators/",
]) {
  const trustHref = dir.includes("calculators") ? 'href="../trust.html"' : 'href="trust.html"';
  for (const file of fs.readdirSync(path.join(SITE, dir))) {
    if (
      !file.endsWith(".html") ||
      file === "404.html" ||
      file.startsWith("google") ||
      file.startsWith("calculator-")
    )
      continue;
    const html = read(`${dir}${file}`);
    if (!html.includes(trustHref))
      problems.push(`${dir}${file}: footer does not link the trust center`);
  }
}

if (problems.length) {
  for (const problem of problems) console.error(`check:legal: ${problem}`);
  console.error(`check:legal: ${problems.length} problem(s) across the legal/trust set.`);
  process.exit(1);
}
console.log(
  `check:legal: ${REQUIRED.length} pages in he/en/ru/fr are indexable, canonical, dated, versioned, in the sitemap and linked from every footer.`,
);
