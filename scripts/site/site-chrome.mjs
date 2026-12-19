// Borrows the top bar, footer and download sheet from the generated features pages, so trust pages
// wear the same site shell as every other page instead of a separate header/footer.
// The language links and the active nav item are rewired to the trust page's slug.
import fs from "node:fs";
import path from "node:path";

const PREFIX = { he: "", en: "en/", ru: "ru/" };

function grab(html, pattern, label) {
  const match = html.match(pattern);
  if (!match) throw new Error(`site-chrome: ${label} not found`);
  return match[0];
}

const slugifyHref = (href, slug) =>
  href.replace(/(?:^|\/)features\.html$/, (match) =>
    match.replace("features.html", `${slug}.html`),
  );

function adaptLanguageLinks(html, lang, slug) {
  let out = html.replace(/<a\b[^>]*\bdata-lang="(?:he|en|ru)"[^>]*>/g, (tag) =>
    tag.replace(/\bhref="([^"]*)"/, (_m, href) => `href="${slugifyHref(href, slug)}"`),
  );
  out = out.replace(
    /(<a\b[^>]*\bdata-lang="(?:he|en|ru)"[^>]*?)\saria-current="true"([^>]*>)/g,
    "$1$2",
  );
  out = out.replace(
    new RegExp(`(<a\\b[^>]*\\bdata-lang="${lang}"[^>]*)(>)`),
    '$1 aria-current="true"$2',
  );
  return out;
}

function markCurrent(header, slug) {
  let out = header.replace(/<summary aria-current="page">/g, "<summary>");
  if (slug === "whats-new" || slug === "privacy-security") {
    out = out.replaceAll(
      `<li><a href="${slug}.html">`,
      `<li><a href="${slug}.html" aria-current="page">`,
    );
  }
  return out;
}

function adaptFooter(footer, slug) {
  return footer.replace(/(<div class="foot-brand">[\s\S]*?<\/div>)/, (block) =>
    block.replace(/<a\b[^>]*hreflang="(?:he|en|ru)"[^>]*>/g, (tag) =>
      tag.replace(/\bhref="([^"]*)"/, (_m, href) => `href="${slugifyHref(href, slug)}"`),
    ),
  );
}

export function loadSiteChrome({ siteDir, lang, slug }) {
  const prefix = PREFIX[lang];
  if (prefix === undefined) throw new Error(`site-chrome: unsupported language ${lang}`);
  const source = fs
    .readFileSync(path.join(siteDir, `${prefix}features.html`), "utf8")
    .replace(/\r\n/g, "\n");

  const header = adaptLanguageLinks(
    markCurrent(grab(source, /<a class="skip"[\s\S]*?<\/header>\n/, "top bar"), slug),
    lang,
    slug,
  );
  const footer = adaptFooter(
    grab(
      source,
      /<footer>[\s\S]*?<\/footer>\n(?:<dialog class="download-dialog"[\s\S]*?<\/dialog>\n)?/,
      "footer",
    ),
    slug,
  );
  const bundle = source.match(
    /<link rel="stylesheet" href="((?:\.\.\/)?assets\/site\.bundle\.css\?v=[^"]*)">/,
  );
  if (!bundle) throw new Error("site-chrome: site.bundle.css link not found");
  const up = lang === "he" ? "" : "../";

  return {
    header,
    footer,
    bundleHref: `${up}assets/${bundle[1].replace(/^.*assets\//, "")}`,
    up,
  };
}

export function siteScripts(lang, extra = []) {
  const up = lang === "he" ? "" : "../";
  const scripts = [
    [up + "assets/site-chrome.js?v=4", true],
    [up + "theme.js?v=0.5.0-29", true],
    [up + "site.js?v=1.2.0-2", true],
    [up + "assets/site-docs-nav.js?v=1", true],
    [up + "os-lead.js", true],
    ...extra.map((src) => [src, true]),
  ];
  return scripts.map(([src]) => `<script type="module" src="${src}"></script>`).join("\n");
}
