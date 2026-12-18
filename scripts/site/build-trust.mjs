// Builds the legal, trust and transparency pages in Hebrew, English and Russian from scripts/site/content/legal-*.mjs,
// writes security.txt, and generates What's New from CHANGELOG.md. Run by `npm run site:build` after build-pages.
//
// Every page is self-canonical, carries he/en/ru hreflang plus x-default, JSON-LD, a visible update date and a version,
// a table of contents, an "in short" box and the same Trust & Legal footer. Pages are indexable on purpose.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { installWriteRetry } from "../lib/fs-retry.mjs";
installWriteRetry();

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "../..");
const SITE = path.join(ROOT, "website");
const CONTENT = path.join(HERE, "content");
const ORIGIN = "https://sergey-bar.github.io/Penny/";
const REPO = "https://github.com/Sergey-Bar/Penny";

const LANGS = {
  he: {
    prefix: "",
    up: "",
    html: "he",
    dir: "rtl",
    locale: "he_IL",
    name: "\u05e2\u05d1\u05e8\u05d9\u05ea",
  },
  en: { prefix: "en/", up: "../", html: "en", dir: "ltr", locale: "en_US", name: "English" },
  ru: {
    prefix: "ru/",
    up: "../",
    html: "ru",
    dir: "ltr",
    locale: "ru_RU",
    name: "\u0420\u0443\u0441\u0441\u043a\u0438\u0439",
  },
};
const LANG_KEYS = Object.keys(LANGS);

const LABEL_KEY = {
  "privacy-rights": "privacyRights",
  "whats-new": "whatsNew",
  "privacy-security": "privacySecurity",
};

const load = async (name) => (await import(pathToFileURL(path.join(CONTENT, name)).href)).default;
const UI = await load("ui-strings.mjs");
const makeWhatsNew = await load("whats-new-strings.mjs");
const modules = await Promise.all(
  fs
    .readdirSync(CONTENT)
    .filter((f) => /^legal-.*\.mjs$/.test(f))
    .sort((a, b) => a.localeCompare(b))
    .map(load),
);
const PAGES = modules.flat();
const bySlug = Object.fromEntries(PAGES.map((p) => [p.slug, p]));
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const clip = (s, max = 160) => {
  const text = String(s).replace(/\s+/g, " ").trim();
  return text.length <= max ? text : text.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
};
const jsonLd = (data) => JSON.stringify(data).replace(/</g, "\\u003c");
const writeFile = (rel, text) => {
  const full = path.join(SITE, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
};
const label = (slug, lang) => UI[lang][LABEL_KEY[slug] ?? slug] ?? slug;

const langHref = (here, target, slug) => {
  if (here === target) return `${slug}.html`;
  if (here === "he") return `${target}/${slug}.html`;
  const prefix = target === "he" ? "" : `${target}/`;
  return `../${prefix}${slug}.html`;
};
const canonical = (lang, slug) => `${ORIGIN}${LANGS[lang].prefix}${slug}.html`;
const homeUrl = (lang) => `${ORIGIN}${LANGS[lang].prefix}`;

function head(lang, page) {
  const L = LANGS[lang];
  const title = page[lang].title;
  const desc = page[lang].desc;
  const url = canonical(lang, page.slug);
  const fonts =
    lang === "ru"
      ? [
          ["rubik-latin.woff2", "latin"],
          ["rubik-cyrillic.woff2", "cyrillic"],
        ]
      : lang === "he"
        ? [
            ["rubik-hebrew.woff2", "hebrew"],
            ["rubik-latin.woff2", "latin"],
          ]
        : [["rubik-latin.woff2", "latin"]];
  const preload = fonts
    .filter(([f]) => fs.existsSync(path.join(SITE, "assets/fonts", f)))
    .map(
      ([f]) =>
        `<link rel="preload" href="${L.up}assets/fonts/${f}" as="font" type="font/woff2" crossorigin>`,
    )
    .join("\n");
  const alternates = LANG_KEYS.map(
    (l) => `<link rel="alternate" hreflang="${l}" href="${canonical(l, page.slug)}">`,
  ).join("\n");
  const ogLocaleAlt = LANG_KEYS.filter((l) => l !== lang)
    .map((l) => `<meta property="og:locale:alternate" content="${LANGS[l].locale}">`)
    .join("\n");
  const ogImage = `${ORIGIN}assets/og/${page.slug}-${lang}.png`;
  const feed =
    page.slug === "whats-new"
      ? `<link rel="alternate" type="application/rss+xml" title="${esc(title)}" href="whats-new.xml">`
      : "";
  return `<!doctype html>
<html lang="${L.html}" dir="${L.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Penny</title>
<meta name="description" content="${esc(clip(desc))}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%2315141a'/%3E%3Crect x='10' y='11' width='4' height='10' rx='2' fill='white'/%3E%3Crect x='18' y='11' width='4' height='10' rx='2' fill='white'/%3E%3C/svg%3E">
${preload}
<meta name="theme-color" content="#f4f4f6" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0c0b0e" media="(prefers-color-scheme: dark)">
<script>(function(){var d=document.documentElement,t=null;try{t=localStorage.getItem("penny.site.theme")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.dataset.theme=t;d.classList.add("js")})()</script>
<script src="${L.up}lang.js?v=3"></script>
<link rel="stylesheet" href="${L.up}assets/trust.css?v=1">
<link rel="canonical" href="${url}">
${alternates}
<link rel="alternate" hreflang="x-default" href="${canonical("he", page.slug)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(title)} · Penny">
<meta property="og:description" content="${esc(clip(desc))}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="Penny">
<meta property="og:locale" content="${L.locale}">
${ogLocaleAlt}
<meta property="og:image" content="${ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:image" content="${ogImage}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)} · Penny">
<meta name="twitter:description" content="${esc(clip(desc))}">
${feed}
</head>`;
}

function header(lang, slug) {
  const here = [
    ["trust", "trust"],
    ["privacy", "privacy"],
    ["terms", "terms"],
    ["security", "security"],
    ["contact", "contact"],
  ]
    .map(
      ([s, key]) =>
        `<li><a href="${langHref(lang, lang, s)}"${s === slug ? ' aria-current="page"' : ""}>${UI[lang][key]}</a></li>`,
    )
    .join("");
  const langs = LANG_KEYS.map(
    (l) =>
      `<a data-lang="${l}" href="${langHref(lang, l, slug)}" hreflang="${l}" lang="${LANGS[l].html}"${l === lang ? ' aria-current="true"' : ""}>${LANGS[l].name}</a>`,
  ).join("");
  const home = lang === "he" ? "./" : lang === "en" ? "./" : "../";
  return `<a class="skip" href="#main">${UI[lang].skip}</a>
<header class="nav trust-nav">
  <div class="wrap">
    <a class="brand" href="${home}" aria-label="${esc(UI[lang].brand)}"><span class="brand-mark" aria-hidden="true"><span></span><span></span></span>Penny</a>
    <nav aria-label="${esc(UI[lang].nav)}"><ul class="nav-links">${here}</ul></nav>
    <div class="trust-lang" role="group" aria-label="${esc(UI[lang].language)}">${langs}</div>
  </div>
</header>`;
}

function footer(lang) {
  const links = (slugs) =>
    slugs
      .map((s) => `<li><a href="${langHref(lang, lang, s)}">${esc(label(s, lang))}</a></li>`)
      .join("");
  const product =
    lang === "ru"
      ? ""
      : `<li><strong>${UI[lang].product}</strong><ul class="trust-foot-links">${[
          "features.html",
          "install.html",
          "calculators.html",
          "docs.html",
        ]
          .map((f) => `<li><a href="${LANGS[lang].up}${f}">${f.replace(".html", "")}</a></li>`)
          .join("")}</ul></li>`;
  const home = lang === "he" ? "./" : lang === "en" ? "./" : "../";
  return `<footer>
  <div class="wrap">
    <div class="foot-brand"><a class="brand" href="${home}"><span class="brand-mark" aria-hidden="true"><span></span><span></span></span>Penny</a><p>${UI[lang].legalLine}</p></div>
    <nav aria-label="${esc(UI[lang].trustLegal)}">
      <ul class="trust-foot-links">
        <li><strong>${UI[lang].trustLegal}</strong><ul class="trust-foot-links">${links(["trust", "privacy", "cookies", "terms", "disclaimer", "risk", "security", "privacy-security", "accessibility", "privacy-rights", "subprocessors", "licenses"])}</ul></li>
        <li><strong>${UI[lang].project}</strong><ul class="trust-foot-links">${links(["about", "contact", "status", "pricing", "verify", "whats-new", "roadmap"])}</ul></li>
        ${product}
        <li><strong>${UI[lang].community}</strong><ul class="trust-foot-links"><li><a href="${REPO}">GitHub</a></li><li><a href="${REPO}/issues">${esc(UI[lang].reportBug)}</a></li><li><a href="${REPO}/security/advisories/new">${esc(UI[lang].reportSecurity)}</a></li></ul></li>
      </ul>
    </nav>
    <div class="foot-bar"><p class="foot-legal">© 2026 Penny · MIT</p><p class="disclaimer">${UI[lang].legalLine}</p><p><a href="${langHref(lang, lang, "privacy-rights")}#choices">${esc(UI[lang].privacyChoices)}</a></p></div>
  </div>
</footer>`;
}

function sectionsHtml(lang, page) {
  return page[lang].sections
    .map(
      (s, i) =>
        `<section aria-labelledby="s${i + 1}"><h2 id="s${i + 1}">${esc(s.h)}</h2>${s.html}</section>`,
    )
    .join("\n");
}

function toc(lang, page) {
  const items = page[lang].sections
    .map((s, i) => `<li><a href="#s${i + 1}">${esc(s.h)}</a></li>`)
    .join("");
  return `<nav class="trust-toc" aria-label="${esc(UI[lang].onThisPage)}"><h2>${esc(UI[lang].onThisPage)}</h2><ol>${items}</ol></nav>`;
}

function renderPage(lang, page) {
  const L = LANGS[lang];
  const c = page[lang];
  const related = (page.related ?? [])
    .filter((s) => bySlug[s])
    .map((s) => `<a href="${langHref(lang, lang, s)}">${esc(label(s, lang))}</a>`)
    .join(" · ");
  const crumbParent =
    page.slug === "trust"
      ? ""
      : `<a href="${langHref(lang, lang, "trust")}">${esc(UI[lang].trust)}</a><span aria-hidden="true">/</span>`;
  const homeHref = lang === "he" ? "./" : lang === "en" ? "./" : "../";
  const body = `<main id="main" class="wrap trust-main">
  <nav class="trust-crumbs" aria-label="${esc(UI[lang].breadcrumb)}"><a href="${homeHref}">${esc(UI[lang].home)}</a><span aria-hidden="true">/</span>${crumbParent}<span aria-current="page">${esc(c.title)}</span></nav>
  <h1>${esc(c.h1)}</h1>
  <p class="lead">${esc(c.lead)}</p>
  <p class="trust-meta"><span>${esc(UI[lang].updated)}: <time datetime="${page.updated}">${page.updated}</time></span><span>${esc(UI[lang].version)}: ${esc(page.version)}</span></p>
  <aside class="trust-short" aria-label="${esc(UI[lang].inShort)}"><h2>${esc(UI[lang].inShort)}</h2><ul>${c.short.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></aside>
  ${toc(lang, page)}
  <div class="trust-body">${sectionsHtml(lang, page)}</div>
  <div class="trust-end">
    <a href="${REPO}/issues/new/choose">${esc(UI[lang].feedback)}</a>
    ${related ? `<span>${esc(UI[lang].related)}: ${related}</span>` : ""}
    <a href="${langHref(lang, lang, "trust")}">${esc(UI[lang].trust)}</a>
  </div>
</main>
${footer(lang)}
<script type="module" src="${L.up}theme.js?v=0.5.0-29"></script>
</body>
</html>
`;
  const isWhatsNew = page.slug === "whats-new";
  const ldPage = {
    "@type": isWhatsNew ? "CollectionPage" : "WebPage",
    inLanguage: L.html,
    url: canonical(lang, page.slug),
    name: c.title,
    description: clip(c.desc),
    dateModified: page.updated,
    isPartOf: { "@type": "WebSite", name: "Penny", url: homeUrl(lang) },
    publisher: { "@type": "Organization", name: "Penny", url: ORIGIN },
    ...(isWhatsNew
      ? {
          mainEntity: {
            "@type": "ItemList",
            itemListElement: releases.slice(0, 30).map((r, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: `Penny ${r.version}${r.date ? ` (${r.date})` : ""}`,
              url: `${canonical(lang, page.slug)}#v-${r.version}`,
            })),
          },
        }
      : {}),
  };
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      ldPage,
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Penny", item: homeUrl(lang) },
          ...(page.slug === "trust"
            ? [
                {
                  "@type": "ListItem",
                  position: 2,
                  name: UI[lang].trust,
                  item: canonical(lang, "trust"),
                },
              ]
            : [
                {
                  "@type": "ListItem",
                  position: 2,
                  name: UI[lang].trust,
                  item: canonical(lang, "trust"),
                },
                {
                  "@type": "ListItem",
                  position: 3,
                  name: c.title,
                  item: canonical(lang, page.slug),
                },
              ]),
        ],
      },
    ],
  };
  return `${head(lang, page)}
<body>
${header(lang, page.slug)}
${body.replace("<main ", `<script type="application/ld+json">${jsonLd(ld)}</script>\n<main `)}`;
}

// ---- What's New from CHANGELOG.md (English body, localized chrome) ----
const changelog = fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8").replace(/\r\n/g, "\n");
const mdInline = (s) =>
  esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, text, href) => {
      // The changelog links repo docs and issues; on the site they must point at GitHub, not at website/docs.
      const target = /^(https?:|#|mailto:)/.test(href)
        ? href
        : `${REPO}/blob/main/${href.replace(/^\.?\//, "")}`;
      return `<a href="${target}">${text}</a>`;
    });
function parseChangelog(md) {
  const releases = [];
  const blocks = md.split(/^## /m).slice(1);
  for (const block of blocks) {
    const lines = block.split("\n");
    const heading = lines.shift().trim();
    const m = heading.match(/^\[([^\]]+)\](?:\s*-\s*(\d{4}-\d{2}-\d{2}))?/);
    if (!m) continue;
    const version = m[1];
    const date = m[2] ?? "";
    const html = [];
    let list = null;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || /^---+$/.test(line)) {
        if (list) {
          html.push(`<ul>${list.join("")}</ul>`);
          list = null;
        }
        continue;
      }
      if (line.startsWith("### ")) {
        if (list) {
          html.push(`<ul>${list.join("")}</ul>`);
          list = null;
        }
        html.push(`<h3>${mdInline(line.slice(4))}</h3>`);
      } else if (/^[-*] /.test(line)) {
        list ??= [];
        list.push(`<li>${mdInline(line.slice(2))}</li>`);
      } else {
        if (list) {
          html.push(`<ul>${list.join("")}</ul>`);
          list = null;
        }
        html.push(`<p>${mdInline(line)}</p>`);
      }
    }
    if (list) html.push(`<ul>${list.join("")}</ul>`);
    releases.push({ version, date, html: html.join("\n") });
  }
  return releases;
}
const releases = parseChangelog(changelog);
const latest = releases.find((r) => r.version !== "Unreleased");
const whatsNew = makeWhatsNew({ releases, latest, VERSION, UI, REPO });

const all = [...PAGES, whatsNew];

// Write pages in all three locales.
const written = [];
for (const page of all) {
  for (const lang of LANG_KEYS) {
    if (!page[lang]) throw new Error(`build-trust: ${page.slug} has no ${lang} content`);
    writeFile(`${LANGS[lang].prefix}${page.slug}.html`, renderPage(lang, page));
    written.push(`${LANGS[lang].prefix}${page.slug}.html`);
  }
}

// RSS for What's New, one feed per locale. The body of each item is the English changelog note; the header is localized.
const xmlEsc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const rss = (lang) => {
  const L = LANGS[lang];
  const items = releases
    .filter((r) => r.version !== "Unreleased" && r.date)
    .slice(0, 30)
    .map(
      (r) => `    <item>
      <title>${xmlEsc(`Penny ${r.version}`)}</title>
      <link>${xmlEsc(`${canonical(lang, "whats-new")}#v-${r.version}`)}</link>
      <guid isPermaLink="false">${xmlEsc(`penny-${r.version}-${lang}`)}</guid>
      <pubDate>${new Date(`${r.date}T00:00:00Z`).toUTCString()}</pubDate>
      <description>${xmlEsc(`Penny ${r.version} — ${r.date}. See the What's New page for the notes.`)}</description>
    </item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${xmlEsc(`${UI[lang].whatsNew} · Penny`)}</title>
    <link>${xmlEsc(canonical(lang, "whats-new"))}</link>
    <description>${xmlEsc(UI[lang].changelogNote)}</description>
    <language>${L.html}</language>
    <lastBuildDate>${new Date(`${latest?.date ?? "2026-12-16"}T00:00:00Z`).toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
};
for (const lang of LANG_KEYS) writeFile(`${LANGS[lang].prefix}whats-new.xml`, rss(lang));

// security.txt: RFC 9116 contact and policy. The reporting channel is GitHub Security Advisories; no mailbox is claimed.
// RFC 9116 needs an expiry. A fixed date keeps the build deterministic; renew it before the date passes.
const expires = "2027-12-16T00:00:00.000Z";
if (new Date(expires) < new Date()) throw new Error("build-trust: renew security.txt Expires");
const securityTxt = `Contact: ${REPO}/security/advisories/new
Expires: ${expires}
Preferred-Languages: en, he, ru
Canonical: ${ORIGIN}.well-known/security.txt
Policy: ${ORIGIN}security.html
Acknowledgments: ${ORIGIN}trust.html
`;
writeFile("security.txt", securityTxt);
writeFile(".well-known/security.txt", securityTxt);

// Sitemap: add each page for each locale, with he/en/ru alternates and a lastmod, once.
let sitemap = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
const has = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
const alt = (slug) =>
  LANG_KEYS.map(
    (l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${canonical(l, slug)}"/>\n`,
  ).join("");
for (const page of all) {
  for (const lang of LANG_KEYS) {
    const loc = canonical(lang, page.slug);
    if (has.has(loc)) continue;
    sitemap = sitemap.replace(
      "</urlset>",
      `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${page.updated}</lastmod>\n${alt(page.slug)}  </url>\n</urlset>`,
    );
    has.add(loc);
  }
}
fs.writeFileSync(path.join(SITE, "sitemap.xml"), sitemap);

// The docs search index gets the trust pages too, so one search box finds every policy.
const indexPath = path.join(SITE, "assets/docs-index.json");
const index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
// Rebuild the legal entries from the registry on every run, so a removed page cannot linger.
index.pages = (index.pages ?? []).filter((p) => p.kind !== "legal");
const indexed = new Set(index.pages.map((p) => `${p.lang}:${p.url}`));
for (const page of all)
  for (const lang of LANG_KEYS) {
    // Index URLs are relative to the language root; the `lang` field picks the right tree.
    const url = `${page.slug}.html`;
    if (indexed.has(`${lang}:${url}`)) continue;
    index.pages.push({
      title: page[lang].title,
      desc: page[lang].desc,
      section: "trust",
      kind: "legal",
      headings: page[lang].sections.map((s) => s.h),
      url,
      lang,
    });
    indexed.add(`${lang}:${url}`);
  }
index.pages.sort((a, b) => a.url.localeCompare(b.url));
fs.writeFileSync(indexPath, JSON.stringify(index, null, 0) + "\n");

console.log(
  `Built ${written.length} trust/legal pages in 3 languages: ${all.length} documents, plus security.txt and sitemap entries.`,
);
