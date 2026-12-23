// Builds the legal, trust and transparency pages in Hebrew, English and Russian from scripts/site/content/legal-*.mjs,
// writes security.txt, and generates What's New from CHANGELOG.md + whats-new-releases.mjs. Run by `npm run site:build`.
//
// Every page is self-canonical, carries he/en/ru hreflang plus x-default, JSON-LD, a visible update date and a version,
// a table of contents, an "in short" box and the shared site chrome borrowed from the generated features pages.
// Pages are indexable on purpose.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { installWriteRetry } from "../lib/fs-retry.mjs";
import { loadSiteChrome, siteScripts } from "./site-chrome.mjs";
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
const RELEASE_NOTES = await load("whats-new-releases.mjs");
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
const homeHref = () => "./";

function head(lang, page, chrome) {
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
  const dedicatedCss =
    page.layout === "whats-new"
      ? `\n<link rel="stylesheet" href="${L.up}assets/site-whats-new.css?v=2">`
      : page.layout === "explainer"
        ? `\n<link rel="stylesheet" href="${L.up}assets/site-privacy-security.css?v=3">`
        : page.slug === "pricing"
          ? `\n<link rel="stylesheet" href="${L.up}assets/site-pricing.css?v=1">`
          : page.slug === "about"
            ? `\n<link rel="stylesheet" href="${L.up}assets/site-about-project.css?v=1">`
            : "";
  return `<!doctype html>
<html lang="${L.html}" dir="${L.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Penny</title>
<meta name="description" content="${esc(clip(desc))}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<link rel="icon" href="${L.up}assets/favicon.svg" type="image/svg+xml">
<link rel="icon" href="${L.up}assets/favicon.png" sizes="96x96">
<link rel="apple-touch-icon" href="${L.up}assets/apple-touch-icon.png">
${preload}
<meta name="theme-color" content="#f4f6f9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#13171c" media="(prefers-color-scheme: dark)">
<script>(function(){var d=document.documentElement,t=null;try{t=localStorage.getItem("penny.site.theme")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.dataset.theme=t;d.classList.add("js")})()</script>
<script src="${L.up}lang.js?v=3"></script>
<link rel="stylesheet" href="${chrome.bundleHref}">
<link rel="stylesheet" href="${L.up}assets/trust.css?v=2">${dedicatedCss}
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

function trustEnd(lang, page) {
  const related = (page.related ?? [])
    .filter((s) => bySlug[s])
    .map((s) => `<a href="${langHref(lang, lang, s)}">${esc(label(s, lang))}</a>`)
    .join(" · ");
  return `<div class="trust-end">
    <a href="${REPO}/issues/new/choose">${esc(UI[lang].feedback)}</a>
    ${related ? `<span>${esc(UI[lang].related)}: ${related}</span>` : ""}
  </div>`;
}

// The homepage's coins, around a page head's picture.
const heroCoins = (up) =>
  [
    ["coin-gold", 244, 248],
    ["coin-silver", 146, 176],
  ]
    .map(
      ([name, w, h], i) =>
        `<img class="ta-coin ta-${i + 1}" src="${up}assets/hero/${name}.webp" alt="" width="${w}" height="${h}">`,
    )
    .join("");

function crumbs(lang, page) {
  const c = page[lang];
  return `<nav class="trust-crumbs" aria-label="${esc(UI[lang].breadcrumb)}"><a href="${homeHref()}">${esc(UI[lang].home)}</a><span aria-hidden="true">/</span><span aria-current="page">${esc(c.title)}</span></nav>`;
}

// The pricing page leads with its number: Penny's price, then what the paid apps charge per year.
function priceHtml(lang, c) {
  const p = c.price;
  if (!p) return "";
  const money = (n) => {
    const v = new Intl.NumberFormat(lang === "he" ? "he-IL" : "en-US", {
      minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    }).format(n);
    return lang === "he" ? `${v} ₪` : `₪${v}`;
  };
  const max = Math.max(...p.rows.map((r) => r.perYear));
  const rows = p.rows
    .map(
      (r) =>
        `<li><span class="price-name">${esc(r.name)}${r.plan ? ` <small>${esc(p.plans[r.plan])}</small>` : ""}</span><span class="price-bar" aria-hidden="true"><i style="inline-size:${Math.round((r.perYear / max) * 100)}%"></i></span><b>${money(r.perYear)}</b></li>`,
    )
    .join("");
  return `<section class="price-hero" aria-label="${esc(p.label)}">
    <div class="price-own"><p class="price-figure">${esc(p.own)}</p><p class="price-own-note">${esc(p.ownNote)}</p><a class="btn btn-primary" href="install.html">${esc(p.cta)}</a></div>
    <div class="price-others"><h2>${esc(p.othersTitle)}</h2><ul>${rows}</ul><p class="price-note">${esc(p.note)} <a href="compare.html">${esc(p.compare)}</a></p></div>
  </section>\n  `;
}

function trustBody(lang, page) {
  const c = page[lang];
  return `<main id="main" class="wrap trust-main">
  ${crumbs(lang, page)}
  <h1>${esc(c.h1)}</h1>
  <p class="lead">${esc(c.lead)}</p>
  <p class="trust-meta"><span>${esc(UI[lang].updated)}: <time datetime="${page.updated}">${page.updated}</time></span><span>${esc(UI[lang].version)}: <bdi>${esc(page.version)}</bdi></span></p>
  ${priceHtml(lang, c)}<aside class="trust-short" aria-label="${esc(UI[lang].inShort)}"><h2>${esc(UI[lang].inShort)}</h2><ul>${c.short.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></aside>
  ${toc(lang, page)}
  <div class="trust-body">${sectionsHtml(lang, page)}</div>
  ${trustEnd(lang, page)}
</main>${projectHtml(lang, page)}`;
}

// The about page carries the contributors and the technical deep dive that used to sit on the homepage.
function projectHtml(lang, page) {
  if (page.slug !== "about") return "";
  const file = path.join(HERE, "content", `about-project.${lang}.partial`);
  return `\n<div class="proj"><div class="chapter ch-4">\n${fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n")}</div></div>`;
}

// ---- Structured privacy & security explainer ----
const QUICK_ICONS = {
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  device: '<rect x="4" y="3" width="16" height="13" rx="2"/><path d="M8 21h8M12 16v5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  sliders:
    '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
};
const svgIcon = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const MOTION_ICONS = {
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  db: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 4 5.6 4 9s-1.5 6.4-4 9c-2.5-2.6-4-5.6-4-9s1.5-6.4 4-9z"/>',
};

function motionSection(lang, page) {
  const mo = page[lang].motion;
  return `<section class="ps-motion" data-ps-motion aria-labelledby="ps-motion-title">
    <header class="ps-motion-head">
      <p class="ps-eyebrow">${esc(mo.eyebrow)}</p>
      <h2 id="ps-motion-title">${esc(mo.h)}</h2>
      <p class="ps-intro">${esc(mo.intro)}</p>
    </header>
    <div class="ps-map">
      <div class="ps-map-card ps-map-source">
        <span class="ps-map-icon">${svgIcon(MOTION_ICONS.file)}</span>
        <div><h3>${esc(mo.sourceTitle)}</h3><p>${esc(mo.sourceSub)}</p></div>
      </div>
      <div class="ps-wire ps-wire-local" aria-hidden="true"><span class="ps-dot ps-dot-local"></span></div>
      <div class="ps-map-card ps-map-local">
        <div class="ps-map-head"><span class="ps-map-icon">${svgIcon(MOTION_ICONS.db)}</span><div><h3>${esc(mo.localTitle)}</h3><p>${esc(mo.localSub)}</p></div></div>
        <ul class="ps-map-chips"><li>${svgIcon(QUICK_ICONS.lock)}<span>${esc(mo.lockChip1)}</span></li><li>${svgIcon(QUICK_ICONS.lock)}<span>${esc(mo.lockChip2)}</span></li></ul>
        <p class="ps-map-note">${esc(mo.lockNote)}</p>
      </div>
      <div class="ps-bridge">
        <div class="ps-gate"><span class="ps-map-icon">${svgIcon(QUICK_ICONS.sliders)}</span><div><b>${esc(mo.gateTitle)}</b><span>${esc(mo.gateSub)}</span></div></div>
        <div class="ps-wire ps-wire-out" aria-hidden="true"><span class="ps-dot ps-dot-out"></span></div>
      </div>
      <div class="ps-map-card ps-map-outside">
        <div class="ps-map-head"><span class="ps-map-icon">${svgIcon(MOTION_ICONS.globe)}</span><div><h3>${esc(mo.outTitle)}</h3><p>${esc(mo.outSub)}</p></div></div>
        <ul class="ps-map-out-list">${mo.outItems.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
        <p class="ps-map-note">${esc(mo.noServer)}</p>
      </div>
    </div>
    <div class="ps-motion-foot">
      <p class="ps-motion-caption">${esc(mo.caption)}</p>
      <button type="button" class="ps-motion-toggle" data-ps-motion-toggle data-label-play="${esc(mo.play)}" data-label-pause="${esc(mo.pause)}" aria-pressed="true"><span data-ps-motion-label>${esc(mo.pause)}</span></button>
    </div>
  </section>`;
}

function explainerToc(lang, page) {
  const c = page[lang];
  return [
    ["what-stays", c.local.h],
    ["protection", c.protection.h],
    ["scenarios", c.scenarios.h],
    ["limits", c.limits.h],
    ["controls", c.controls.h],
    ["policies", c.links.h],
    ["report", c.report.h],
  ];
}

function explainerBody(lang, page) {
  const c = page[lang];
  const tocItems = explainerToc(lang, page)
    .map(([id, h]) => `<li><a href="#${id}">${esc(h)}</a></li>`)
    .join("");
  const quick = c.quick
    .map(
      (q) =>
        `<article class="ps-quick-card"><span class="ps-quick-icon">${svgIcon(QUICK_ICONS[q.icon] ?? QUICK_ICONS.lock)}</span><h3>${esc(q.h)}</h3><p>${esc(q.p)}</p></article>`,
    )
    .join("");
  const localItems = c.local.localItems
    .map(
      (item) =>
        `<article class="ps-local-card"><h3>${esc(item.h)}</h3><p>${esc(item.p)}</p></article>`,
    )
    .join("");
  const cols = c.local.outboundColumns;
  const matrixHead = cols.map((col) => `<th scope="col">${esc(col)}</th>`).join("");
  const matrixBody = c.local.outboundRows
    .map(
      (row) =>
        `<tr><th scope="row" data-label="${esc(cols[0])}">${esc(row.name)}</th>` +
        [row.when, row.sent, row.notSent, row.party]
          .map((value, i) => `<td data-label="${esc(cols[i + 1])}">${esc(value)}</td>`)
          .join("") +
        `</tr>`,
    )
    .join("");
  const protection = c.protection.items
    .map(
      (item) =>
        `<article class="ps-protect-card"><h3>${esc(item.h)}</h3><p>${esc(item.p)}</p></article>`,
    )
    .join("");
  const scenarios = c.scenarios.items
    .map(
      (item) => `<article class="ps-case"><h3>${esc(item.q)}</h3><p>${esc(item.a)}</p></article>`,
    )
    .join("");
  const limits = c.limits.items.map((item) => `<li>${esc(item)}</li>`).join("");
  const controls = c.controls.items
    .map(
      (item) =>
        `<article class="ps-control"><h3>${esc(item.h)}</h3><p>${esc(item.p)}</p></article>`,
    )
    .join("");
  const links = c.links.items
    .map(
      (item) =>
        `<a class="ps-policy-link" href="${esc(item.slug)}.html"><h3>${esc(item.h)}</h3><p>${esc(item.p)}</p></a>`,
    )
    .join("");

  const up = LANGS[lang].up;
  return `<main id="main" class="ps-main">
  <header class="page-head tab-hero ps-hero">
    <div class="wrap">
      ${crumbs(lang, page)}
      <h1>${esc(c.h1)}</h1>
      <p class="lead">${esc(c.lead)}</p>
      <p class="trust-meta"><span>${esc(UI[lang].updated)}: <time datetime="${page.updated}">${page.updated}</time></span><span>${esc(UI[lang].version)}: <bdi>${esc(page.version)}</bdi></span></p>
      <div class="tab-art" aria-hidden="true"><img class="ta-vault" src="${up}assets/hero/vault-front.webp" alt="" width="700" height="1041" fetchpriority="high"></div>
    </div>
  </header>
  <div class="wrap ps-body">
  <section class="ps-quick" aria-labelledby="ps-quick-title">
    <h2 class="sr" id="ps-quick-title">${esc(UI[lang].inShort)}</h2>
    <div class="ps-quick-grid">${quick}</div>
  </section>
  ${motionSection(lang, page)}
  <nav class="ps-toc" aria-label="${esc(UI[lang].onThisPage)}">
    <p class="ps-toc-title">${esc(UI[lang].onThisPage)}</p>
    <ol>${tocItems}</ol>
  </nav>
  <section class="ps-section" id="what-stays" aria-labelledby="ps-h-stays">
    <h2 id="ps-h-stays">${esc(c.local.h)}</h2>
    <p class="ps-intro">${esc(c.local.intro)}</p>
    <h3 class="ps-sub">${esc(c.local.localTitle)}</h3>
    <div class="ps-local-grid">${localItems}</div>
    <h3 class="ps-sub">${esc(c.local.outboundTitle)}</h3>
    <div class="ps-matrix-wrap">
      <table class="ps-matrix">
        <caption class="sr">${esc(c.local.outboundTitle)}</caption>
        <thead><tr>${matrixHead}</tr></thead>
        <tbody>${matrixBody}</tbody>
      </table>
    </div>
  </section>
  <section class="ps-section" id="protection" aria-labelledby="ps-h-protection">
    <h2 id="ps-h-protection">${esc(c.protection.h)}</h2>
    <p class="ps-intro">${esc(c.protection.intro)}</p>
    <div class="ps-protect-grid">${protection}</div>
  </section>
  <section class="ps-section" id="scenarios" aria-labelledby="ps-h-scenarios">
    <h2 id="ps-h-scenarios">${esc(c.scenarios.h)}</h2>
    <p class="ps-intro">${esc(c.scenarios.intro)}</p>
    <div class="ps-cases">${scenarios}</div>
  </section>
  <section class="ps-section ps-limits" id="limits" aria-labelledby="ps-h-limits">
    <h2 id="ps-h-limits">${esc(c.limits.h)}</h2>
    <p class="ps-intro">${esc(c.limits.intro)}</p>
    <ul>${limits}</ul>
  </section>
  <section class="ps-section" id="controls" aria-labelledby="ps-h-controls">
    <h2 id="ps-h-controls">${esc(c.controls.h)}</h2>
    <p class="ps-intro">${esc(c.controls.intro)}</p>
    <div class="ps-controls">${controls}</div>
  </section>
  <section class="ps-section" id="policies" aria-labelledby="ps-h-policies">
    <h2 id="ps-h-policies">${esc(c.links.h)}</h2>
    <p class="ps-intro">${esc(c.links.intro)}</p>
    <div class="ps-policy-grid">${links}</div>
  </section>
  <section class="ps-report" id="report" aria-labelledby="ps-h-report">
    <h2 id="ps-h-report">${esc(c.report.h)}</h2>
    <p>${esc(c.report.p)}</p>
    <a class="btn btn-primary" href="${REPO}/security/advisories/new" rel="noopener">${esc(c.report.cta)}</a>
  </section>
  ${trustEnd(lang, page)}
  </div>
</main>`;
}

// ---- What's New: localized release notes, version strip and one active panel ----
const RELEASE_BY_VERSION = new Map(RELEASE_NOTES.map((r) => [r.version, r]));
const detailsUrl = (version) =>
  version === "0.6.0" ? `${REPO}/blob/main/CHANGELOG.md` : `${REPO}/releases/tag/v${version}`;

function whatsNewBody(lang, page) {
  const c = page[lang];
  const ordered = released.map((r) => {
    const note = RELEASE_BY_VERSION.get(r.version);
    return { version: r.version, date: r.date, ...note[lang] };
  });
  const latestVersion = page.version;
  const tabs = ordered
    .map((r) => {
      const isLatest = r.version === latestVersion;
      return `<button type="button" class="wn-tab${isLatest ? " is-active" : ""}" id="wn-tab-${r.version}" role="tab" aria-controls="v-${r.version}" aria-selected="${isLatest ? "true" : "false"}"${isLatest ? ' aria-current="true"' : ""} tabindex="${isLatest ? "0" : "-1"}" data-wn-version-tab data-version="${r.version}"><bdi class="wn-tab-version">${esc(r.version)}</bdi><time datetime="${r.date}">${r.date}</time>${isLatest ? `<span class="wn-tab-latest">${esc(c.latestBadge)}</span>` : ""}</button>`;
    })
    .join("");
  const panels = ordered
    .map((r) => {
      const isLatest = r.version === latestVersion;
      const highlights = r.highlights.map((item) => `<li>${esc(item)}</li>`).join("");
      const fixes = r.fixes?.length
        ? `<h3 class="wn-sub">${esc(c.fixesLabel)}</h3><ul class="wn-fixes">${r.fixes.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`
        : "";
      const notes = r.notes?.length
        ? `<div class="wn-note"><h3 class="wn-sub">${esc(c.notesLabel)}</h3><ul>${r.notes.map((item) => `<li>${esc(item)}</li>`).join("")}</ul></div>`
        : "";
      return `<section class="wn-release" id="v-${r.version}" role="tabpanel" aria-labelledby="wn-tab-${r.version}" data-wn-release data-version="${r.version}">
        <header class="wn-release-head">
          <p class="wn-release-kicker">${esc(c.latestLabel)}</p>
          <h2 id="wn-title-${r.version}" tabindex="-1">Penny ${esc(r.version)}</h2>
          <p class="wn-release-date"><time datetime="${r.date}">${r.date}</time>${isLatest ? `<span class="wn-latest-badge">${esc(c.latestBadge)}</span>` : ""}</p>
        </header>
        <p class="wn-summary">${esc(r.summary)}</p>
        <h3 class="wn-highlights-title">${esc(c.highlightsTitle).replace("{v}", `<bdi>${r.version}</bdi>`)}</h3>
        <ul class="wn-highlights">${highlights}</ul>
        ${fixes}${notes}
        <p class="wn-details"><a href="${detailsUrl(r.version)}" rel="noopener">${esc(c.detailsLabel)}</a></p>
      </section>`;
    })
    .join("");
  const up = LANGS[lang].up;
  return `<main id="main" class="wn-main" data-whats-new>
  <header class="page-head tab-hero wn-hero">
    <div class="wrap">
    ${crumbs(lang, page)}
    <h1>${esc(c.h1)}</h1>
    <p class="lead">${esc(c.lead)}</p>
    <p class="wn-meta"><span>${esc(UI[lang].version)}: <bdi>${esc(latestVersion)}</bdi></span><span><time datetime="${latest?.date ?? page.updated}">${latest?.date ?? page.updated}</time></span></p>
    <p class="wn-hero-links"><a href="verify.html">${esc(c.verifyLink)}</a> <span aria-hidden="true">·</span> <a href="${REPO}/blob/main/CHANGELOG.md" rel="noopener">${esc(c.changelogLink)}</a> <span aria-hidden="true">·</span> <a href="${REPO}/releases" rel="noopener">${esc(c.releasesLink)}</a> <span aria-hidden="true">·</span> <a href="whats-new.xml">${esc(c.rssLink)}</a></p>
    <div class="tab-art wn-art" aria-hidden="true"><span class="wn-num" dir="ltr">${latestVersion.replace(/-(.+)$/, "<small>$1</small>")}</span>${heroCoins(up)}</div>
    </div>
  </header>
  <div class="wrap wn-body">
  <div class="wn-layout">
    <aside class="wn-side" aria-label="${esc(c.versionsAria)}">
      <div class="wn-version-list" role="tablist" aria-orientation="vertical" aria-label="${esc(c.versionsAria)}">${tabs}</div>
    </aside>
    <div class="wn-panels">${panels}</div>
  </div>
  <section class="wn-about" aria-label="${esc(c.howTitle)}">
    <div><h2>${esc(c.howTitle)}</h2><p>${esc(c.howBody)}</p><p><a href="verify.html">${esc(c.verifyLink)}</a> <span aria-hidden="true">·</span> <a href="${REPO}/releases" rel="noopener">${esc(c.releasesLink)}</a></p></div>
    <div><h2>${esc(c.meaningTitle)}</h2><p>${esc(c.meaningBody)}</p></div>
  </section>
  ${trustEnd(lang, page)}
  </div>
</main>`;
}

function headingsFor(lang, page) {
  if (page.layout === "whats-new") return page[lang].indexHeadings;
  if (page.layout === "explainer")
    return explainerToc(lang, page)
      .map(([, h]) => h)
      .concat([UI[lang].related]);
  return page[lang].sections.map((s) => s.h);
}

function renderPage(lang, page) {
  const L = LANGS[lang];
  const c = page[lang];
  const chrome = loadSiteChrome({ siteDir: SITE, lang, slug: page.slug });
  const main =
    page.layout === "whats-new"
      ? whatsNewBody(lang, page)
      : page.layout === "explainer"
        ? explainerBody(lang, page)
        : trustBody(lang, page);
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
            itemListElement: released.slice(0, 30).map((r, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: `Penny ${r.version}${r.date ? ` (${r.date})` : ""}`,
              url: `${canonical(lang, page.slug)}#v-${r.version}`,
            })),
          },
        }
      : {}),
  };
  const graph = [
    ldPage,
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Penny", item: homeUrl(lang) },
        { "@type": "ListItem", position: 2, name: c.title, item: canonical(lang, page.slug) },
      ],
    },
  ];
  if (page.layout === "explainer") {
    graph.push({
      "@type": "FAQPage",
      mainEntity: c.scenarios.items.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    });
  }
  const ld = { "@context": "https://schema.org", "@graph": graph };
  const extraScripts =
    page.layout === "whats-new"
      ? [`${L.up}assets/site-whats-new.js?v=1`]
      : page.layout === "explainer"
        ? [`${L.up}assets/site-privacy-security.js?v=1`]
        : page.slug === "about"
          ? [`${L.up}gh-stats.js?v=7`, `${L.up}assets/about-project.js?v=1`]
          : [];
  return `${head(lang, page, chrome)}
<body class="trust-page">
${chrome.header}
<script type="application/ld+json">${jsonLd(ld)}</script>
${main}
${chrome.footer}
${siteScripts(lang, extraScripts)}
</body>
</html>
`;
}

// ---- What's New from CHANGELOG.md, with localized notes from whats-new-releases.mjs ----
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
const released = releases.filter((r) => r.version !== "Unreleased" && r.date);
const latest = released[0];
if (!latest) throw new Error("build-trust: CHANGELOG has no released version");

// The What's New page must have a summary, highlights and a date for every changelog version, in every language.
const changelogVersions = new Set(released.map((r) => r.version));
const noteVersions = new Set(RELEASE_BY_VERSION.keys());
for (const r of released) {
  const note = RELEASE_BY_VERSION.get(r.version);
  if (!note) throw new Error(`build-trust: whats-new-releases.mjs is missing ${r.version}`);
  if (note.date !== r.date)
    throw new Error(
      `build-trust: ${r.version} date ${note.date} does not match CHANGELOG ${r.date}`,
    );
  for (const lang of LANG_KEYS) {
    const text = note[lang];
    if (!text) throw new Error(`build-trust: ${r.version} has no ${lang} release note`);
    if (!text.summary || !text.summary.trim())
      throw new Error(`build-trust: ${r.version} ${lang} has no summary`);
    if (!Array.isArray(text.highlights) || text.highlights.length < 2)
      throw new Error(`build-trust: ${r.version} ${lang} needs at least two highlights`);
    if (!text.highlights.every((h) => typeof h === "string" && h.trim()))
      throw new Error(`build-trust: ${r.version} ${lang} has an empty highlight`);
    for (const key of ["fixes", "notes"])
      if (
        text[key] !== undefined &&
        (!Array.isArray(text[key]) || !text[key].every((h) => typeof h === "string" && h.trim()))
      )
        throw new Error(`build-trust: ${r.version} ${lang} ${key} must be non-empty strings`);
  }
}
for (const version of noteVersions)
  if (!changelogVersions.has(version))
    throw new Error(`build-trust: whats-new-releases.mjs has ${version} which is not in CHANGELOG`);

const whatsNew = makeWhatsNew({ latest, VERSION, UI, REPO });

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

// RSS for What's New, one feed per locale, with a localized title and summary per version and #v- links.
const xmlEsc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const rss = (lang) => {
  const L = LANGS[lang];
  const items = released
    .slice(0, 30)
    .map((r) => {
      const note = RELEASE_BY_VERSION.get(r.version)[lang];
      return `    <item>
      <title>${xmlEsc(`${whatsNew[lang].title}: Penny ${r.version}`)}</title>
      <link>${xmlEsc(`${canonical(lang, "whats-new")}#v-${r.version}`)}</link>
      <guid isPermaLink="false">${xmlEsc(`penny-${r.version}-${lang}`)}</guid>
      <pubDate>${new Date(`${r.date}T00:00:00Z`).toUTCString()}</pubDate>
      <description>${xmlEsc(note.summary)}</description>
    </item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${xmlEsc(`${whatsNew[lang].title} · Penny`)}</title>
    <link>${xmlEsc(canonical(lang, "whats-new"))}</link>
    <description>${xmlEsc(whatsNew[lang].lead)}</description>
    <language>${L.html}</language>
    <lastBuildDate>${new Date(`${latest.date}T00:00:00Z`).toUTCString()}</lastBuildDate>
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
Preferred-Languages: en, he, ru, fr
Canonical: ${ORIGIN}.well-known/security.txt
Policy: ${ORIGIN}security.html
Acknowledgments: ${ORIGIN}trust.html
`;
writeFile("security.txt", securityTxt);
writeFile(".well-known/security.txt", securityTxt);

// Sitemap: add each page for each locale, or refresh its lastmod, with he/en/ru alternates once.
let sitemap = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
const has = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
const alt = (slug) =>
  LANG_KEYS.map(
    (l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${canonical(l, slug)}"/>\n`,
  ).join("");
const regexEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
for (const page of all) {
  for (const lang of LANG_KEYS) {
    const loc = canonical(lang, page.slug);
    if (has.has(loc)) {
      sitemap = sitemap.replace(
        new RegExp(`(<loc>${regexEsc(loc)}</loc>\\s*<lastmod>)[^<]*(</lastmod>)`),
        `$1${page.updated}$2`,
      );
      continue;
    }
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
      headings: headingsFor(lang, page),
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
