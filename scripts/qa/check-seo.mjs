#!/usr/bin/env node
/**
 * Technical and on-page SEO gate for the built website.
 *
 * Every indexable page needs a unique title and description, a canonical URL that
 * matches its own path, he/en/ru/fr hreflang and valid JSON-LD. The sitemap must contain
 * every indexable page exactly once, with a lastmod, and the old flat calculator
 * URLs must not return. Run after `npm run site:build`.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SITE = path.join(ROOT, "website");
const ORIGIN = "https://sergey-bar.github.io/Penny/";
const CONTENT = path.join(ROOT, "scripts", "site", "content");
const { CALCULATORS } = await import(pathToFileURL(path.join(CONTENT, "calculators.mjs")).href);
const errors = [];

const htmlFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name.startsWith(".") ? [] : htmlFiles(full);
    return entry.name.endsWith(".html") ? [full] : [];
  });

const attribute = (html, name) =>
  html.match(new RegExp(`<meta[^>]+name="${name}"[^>]+content="([^"]*)"`, "i"))?.[1];
const link = (html, rel) =>
  html.match(new RegExp(`<link[^>]+rel="${rel}"[^>]+href="([^"]*)"`, "i"))?.[1];

const expectedUrl = (rel) => {
  if (rel === "index.html") return ORIGIN;
  if (rel.endsWith("/index.html")) return ORIGIN + rel.slice(0, -"index.html".length);
  return ORIGIN + rel;
};

const indexed = [];
for (const file of htmlFiles(SITE)) {
  if (path.basename(file).startsWith("google")) continue;
  const html = fs.readFileSync(file, "utf8");
  if ((attribute(html, "robots") ?? "").includes("noindex")) continue;
  const rel = path.relative(SITE, file).replaceAll("\\", "/");
  const url = expectedUrl(rel);
  const title = html
    .match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
    ?.replace(/\s+/g, " ")
    .trim();
  const description = attribute(html, "description")?.trim();
  const canonical = link(html, "canonical");
  const hrefs = [...html.matchAll(/hreflang="([^"]+)"/g)].map((match) => match[1]);
  indexed.push({ rel, url, title, description, canonical });

  if (!title) errors.push(`${rel}: missing title`);
  if (!description) errors.push(`${rel}: missing description`);
  if (!canonical) errors.push(`${rel}: missing canonical`);
  else if (canonical !== url) errors.push(`${rel}: canonical ${canonical} != ${url}`);
  if (!hrefs.includes("he")) errors.push(`${rel}: missing hreflang=he`);
  if (!hrefs.includes("en")) errors.push(`${rel}: missing hreflang=en`);
  if (!hrefs.includes("x-default")) errors.push(`${rel}: missing hreflang=x-default`);
  // A page that has a Russian twin must point at it. Russian is currently published for the trust pages.
  if (!rel.startsWith("en/") && fs.existsSync(path.join(SITE, "ru", rel)) && !hrefs.includes("ru"))
    errors.push(`${rel}: has a /ru/ twin but no hreflang=ru`);
  // Every hreflang must resolve to that language's version of this same page, not to another page's twin.
  const languageUrl = (language) => {
    let base = rel;
    if (base.startsWith("en/") || base.startsWith("ru/") || base.startsWith("fr/"))
      base = base.slice(3);
    if (language !== "he") base = `${language}/${base}`;
    if (base === "index.html") return ORIGIN;
    if (base.endsWith("/index.html")) return ORIGIN + base.slice(0, -"index.html".length);
    return ORIGIN + base;
  };
  for (const match of html.matchAll(/<link\b[^>]*>/g)) {
    const tag = match[0];
    const lang = tag.match(/hreflang="([^"]+)"/)?.[1];
    const href = tag.match(/href="([^"]+)"/)?.[1];
    if (!lang || !href) continue;
    const expected = languageUrl(lang === "x-default" ? "he" : lang);
    if (href !== expected)
      errors.push(`${rel}: hreflang=${lang} points to ${href}, expected ${expected}`);
  }

  let jsonLd = 0;
  for (const block of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    jsonLd += 1;
    try {
      JSON.parse(block[1]);
    } catch {
      errors.push(`${rel}: invalid JSON-LD`);
    }
  }
  if (!jsonLd) errors.push(`${rel}: missing JSON-LD`);
}

for (const key of ["title", "description", "canonical"]) {
  const seen = new Map();
  for (const page of indexed) {
    const value = page[key];
    if (!value) continue;
    if (seen.has(value)) errors.push(`${page.rel}: duplicate ${key} with ${seen.get(value)}`);
    else seen.set(value, page.rel);
  }
}

const sitemapFile = path.join(SITE, "sitemap.xml");
const sitemap = fs.readFileSync(sitemapFile, "utf8");
const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((match) => match[1]);
const locs = entries.map((entry) => entry.match(/<loc>([^<]+)<\/loc>/)?.[1] ?? "");
const seenLocs = new Set();
for (const [index, entry] of entries.entries()) {
  const loc = locs[index];
  if (!loc) {
    errors.push(`sitemap entry ${index}: missing loc`);
    continue;
  }
  if (seenLocs.has(loc)) errors.push(`sitemap: duplicate loc ${loc}`);
  seenLocs.add(loc);
  if (!entry.includes("<lastmod>")) errors.push(`sitemap: ${loc} has no lastmod`);
  if (/\/calculator-[^/]+\.html$/.test(loc)) errors.push(`sitemap: flat calculator URL ${loc}`);
  const rel = loc.replace(ORIGIN, "");
  const file = path.join(SITE, rel || "index.html");
  if (!fs.existsSync(file) && !fs.existsSync(path.join(file, "index.html")))
    errors.push(`sitemap: ${loc} has no file`);
}
for (const page of indexed)
  if (!seenLocs.has(page.url)) errors.push(`${page.rel}: missing from sitemap`);
for (const calculator of CALCULATORS)
  for (const prefix of ["", "en/", "ru/", "fr/"]) {
    const loc = `${ORIGIN}${prefix}calculators/${calculator.slug}.html`;
    if (!seenLocs.has(loc)) errors.push(`${loc}: missing calculator page in sitemap`);
  }

const home = fs.readFileSync(path.join(SITE, "index.html"), "utf8");
for (const type of ["WebSite", "SoftwareApplication", "SearchAction"])
  if (!home.includes(`"@type": "${type}"`) && !home.includes(`"@type":"${type}"`))
    errors.push(`index.html: missing ${type} JSON-LD`);
if (!/name="robots"[^>]*content="index,follow/.test(home))
  errors.push("index.html: robots does not allow indexing");

if (errors.length) {
  for (const error of errors) console.error(`check:seo: ${error}`);
  process.exit(1);
}
console.log(
  `check:seo: ${indexed.length} indexable pages, ${entries.length} sitemap entries, unique titles and descriptions, canonical/hreflang/JSON-LD present`,
);
