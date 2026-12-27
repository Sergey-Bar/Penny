#!/usr/bin/env node
// Verifies that the generated website (he/en pages, sitemap, search index) matches the content
// sources exactly, including calculator canonical pages and their deep-docs links.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SITE = path.join(ROOT, "website");
const contentDir = path.join(ROOT, "scripts/site/content");
const load = async (file) => import(pathToFileURL(path.join(contentDir, file)).href);
const docsFiles = fs.readdirSync(contentDir).filter((file) => /^docs-.*\.mjs$/.test(file));
const docsModules = await Promise.all(docsFiles.map(load));
const pages = docsModules.flatMap((module) => module.PAGES ?? []);
const { CALCULATORS } = await load("calculators.mjs");
const sitemap = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
const searchIndex = JSON.parse(fs.readFileSync(path.join(SITE, "assets/docs-index.json"), "utf8"));
const issues = [];
const need = (condition, message) => {
  if (!condition) issues.push(message);
};

for (const page of pages) {
  for (const lang of ["", "en"]) {
    const file = path.join(SITE, lang, `docs-${page.slug}.html`);
    need(fs.existsSync(file), `missing generated page ${lang || "he"}/${page.slug}`);
    need(
      searchIndex.pages.some(
        (entry) => entry.lang === (lang || "he") && entry.url.endsWith(`docs-${page.slug}.html`),
      ),
      `missing search index entry for ${lang || "he"}/${page.slug}`,
    );
  }
  need(sitemap.includes(`docs-${page.slug}.html`), `missing sitemap entry for docs-${page.slug}`);
}

for (const calculator of CALCULATORS) {
  for (const lang of ["", "en"]) {
    const file = path.join(SITE, lang, "calculators", `${calculator.slug}.html`);
    need(
      fs.existsSync(file),
      `missing calculator page ${lang || "he"}/calculators/${calculator.slug}.html`,
    );
    if (fs.existsSync(file)) {
      const html = fs.readFileSync(file, "utf8");
      need(html.includes('id="calc-result"'), `calculator ${calculator.slug} is not live`);
      need(
        !/<video\b|\bhls\.js\b|jwplayer/i.test(html),
        `calculator ${calculator.slug} loads heavy video assets`,
      );
      for (const doc of calculator.docs ?? []) {
        need(
          html.includes(`docs-${doc}.html`),
          `calculator ${calculator.slug} does not link to docs-${doc}`,
        );
        need(
          pages.some((page) => page.slug === doc),
          `calculator ${calculator.slug} links to unknown docs page ${doc}`,
        );
      }
    }
    const flat = path.join(SITE, lang, `calculator-${calculator.id}.html`);
    need(
      fs.existsSync(flat),
      `missing calculator redirect ${lang || "he"}/calculator-${calculator.id}.html`,
    );
  }
  need(
    sitemap.includes(`/calculators/${calculator.slug}.html`),
    `missing sitemap entry for calculator ${calculator.slug}`,
  );
  const hub = fs.readFileSync(path.join(SITE, "calculators.html"), "utf8");
  need(
    hub.includes(`id="calc-${calculator.id}"`),
    `calculators hub is missing panel ${calculator.id}`,
  );
  need(
    hub.includes(`data-calc-target="${calculator.id}"`),
    `calculators hub is missing index link ${calculator.id}`,
  );
  need(
    hub.includes(`href="calculators/${calculator.slug}.html"`),
    `calculators hub is missing permalink ${calculator.slug}`,
  );
}

if (issues.length > 0) {
  console.error("check:site-sync failed:");
  for (const issue of issues.slice(0, 60)) console.error(`- ${issue}`);
  if (issues.length > 60) console.error(`...and ${issues.length - 60} more`);
  process.exit(1);
}
console.log(
  `check:site-sync: ${pages.length} reference pages, ${CALCULATORS.length} calculators, he/en pages, sitemap and search index match the sources.`,
);
