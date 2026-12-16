// Builds the Russian product landing pages from scripts/site/content/ru-products.mjs, adds hreflang=ru to the
// Hebrew/English twins, and extends the sitemap. Run after build-pages: node scripts/site/build-ru.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "../..");
const SITE = path.join(ROOT, "website");
const ORIGIN = "https://sergey-bar.github.io/Penny/";
const REPO = "https://github.com/Sergey-Bar/Penny";
const pages = (await import(pathToFileURL(path.join(HERE, "content/ru-products.mjs")).href)).default;
const UI = (await import(pathToFileURL(path.join(HERE, "content/ui-strings.mjs")).href)).default.ru;

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const clip = (s, n = 160) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");
const write = (rel, text) => {
  const full = path.join(SITE, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
};
const read = (rel) => fs.readFileSync(path.join(SITE, rel), "utf8");
const urlFor = (lang, slug) => {
  const prefix = lang === "he" ? "" : `${lang}/`;
  return `${ORIGIN}${prefix}${slug === "index" ? "" : `${slug}.html`}`;
};
const hrefFor = (lang, slug) => {
  if (slug === "index") return lang === "he" ? "../" : lang === "en" ? "../en/" : "./";
  return lang === "he" ? `../${slug}.html` : lang === "en" ? `../en/${slug}.html` : `${slug}.html`;
};
const twin = (lang, slug) =>
  lang === "he" ? (slug === "index" ? "index.html" : `${slug}.html`) : `en/${slug === "index" ? "index.html" : `${slug}.html`}`;

function head(page) {
  const url = urlFor("ru", page.slug);
  const alternate = (lang) => `<link rel="alternate" hreflang="${lang}" href="${urlFor(lang, page.slug)}">`;
  return `<!doctype html>
<html lang="ru" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.title)} · Penny</title>
<meta name="description" content="${esc(clip(page.desc))}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%2315141a'/%3E%3Crect x='10' y='11' width='4' height='10' rx='2' fill='white'/%3E%3Crect x='18' y='11' width='4' height='10' rx='2' fill='white'/%3E%3C/svg%3E">
<link rel="preload" href="../assets/fonts/rubik-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="../assets/fonts/rubik-cyrillic.woff2" as="font" type="font/woff2" crossorigin>
<meta name="theme-color" content="#f4f4f6" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0c0b0e" media="(prefers-color-scheme: dark)">
<script>(function(){var d=document.documentElement,t=null;try{t=localStorage.getItem("penny.site.theme")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.dataset.theme=t;d.classList.add("js")})()</script>
<script src="../lang.js?v=3"></script>
<link rel="stylesheet" href="../assets/trust.css?v=1">
<link rel="canonical" href="${url}">
${alternate("he")}
${alternate("en")}
${alternate("ru")}
<link rel="alternate" hreflang="x-default" href="${urlFor("he", page.slug)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(page.title)} · Penny">
<meta property="og:description" content="${esc(clip(page.desc))}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="Penny">
<meta property="og:locale" content="ru_RU">
<meta property="og:locale:alternate" content="he_IL">
<meta property="og:locale:alternate" content="en_US">
<meta property="og:image" content="${ORIGIN}assets/og-en.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(page.title)} · Penny">
<meta name="twitter:description" content="${esc(clip(page.desc))}">
<meta name="twitter:image" content="${ORIGIN}assets/og-en.png">
<style>
.ru-full{margin:28px 0 0;padding:16px 18px;border:1px solid var(--line);border-radius:16px;background:var(--surface)}
.ru-full p{margin:0;color:var(--ink-2)}
.ru-full a{font-weight:600}
</style>
</head>`;
}

function header(page) {
  const nav = pages
    .map(
      (p) =>
        `<li><a href="${hrefFor("ru", p.slug)}"${p.slug === page.slug ? ' aria-current="page"' : ""}>${esc(p.nav)}</a></li>`,
    )
    .join("");
  const langs = [
    ["he", "עברית", hrefFor("he", page.slug)],
    ["en", "English", hrefFor("en", page.slug)],
    ["ru", "Русский", hrefFor("ru", page.slug)],
  ]
    .map(
      ([lang, label, href]) =>
        `<a data-lang="${lang}" href="${href}" hreflang="${lang}" lang="${lang}"${lang === "ru" ? ' aria-current="true"' : ""}>${label}</a>`,
    )
    .join("");
  return `<a class="skip" href="#main">${UI.skip}</a>
<header class="nav trust-nav">
  <div class="wrap">
    <a class="brand" href="./" aria-label="Penny, на главную"><span class="brand-mark" aria-hidden="true"><span></span><span></span></span>Penny</a>
    <nav aria-label="Главная навигация"><ul class="nav-links">${nav}</ul></nav>
    <div class="trust-lang" role="group" aria-label="Язык">${langs}</div>
  </div>
</header>`;
}

function footer() {
  const link = (slug, label) => `<li><a href="${slug}.html">${esc(label)}</a></li>`;
  return `<footer>
  <div class="wrap">
    <div class="foot-brand"><a class="brand" href="./" aria-label="Penny, на главную"><span class="brand-mark" aria-hidden="true"><span></span><span></span></span>Penny</a><p>${UI.legalLine}</p></div>
    <nav aria-label="${UI.trustLegal}">
      <ul class="trust-foot-links">
        <li><strong>${UI.trustLegal}</strong><ul class="trust-foot-links">${[
          ["trust", UI.trust],
          ["privacy", UI.privacy],
          ["cookies", UI.cookies],
          ["terms", UI.terms],
          ["disclaimer", UI.disclaimer],
          ["risk", UI.risk],
          ["security", UI.security],
          ["accessibility", UI.accessibility],
          ["privacy-rights", UI.privacyRights],
          ["subprocessors", UI.subprocessors],
          ["licenses", UI.licenses],
        ]
          .map(([s, l]) => link(s, l))
          .join("")}</ul></li>
        <li><strong>${UI.product}</strong><ul class="trust-foot-links">${pages
          .map((p) => `<li><a href="${hrefFor("ru", p.slug)}">${esc(p.nav)}</a></li>`)
          .join("")}</ul></li>
        <li><strong>${UI.project}</strong><ul class="trust-foot-links">${[
          ["about", UI.about],
          ["contact", UI.contact],
          ["status", UI.status],
          ["pricing", UI.pricing],
          ["verify", UI.verify],
          ["whats-new", UI.whatsNew],
          ["roadmap", UI.roadmap],
        ]
          .map(([s, l]) => link(s, l))
          .join("")}</ul></li>
        <li><strong>${UI.community}</strong><ul class="trust-foot-links"><li><a href="${REPO}">GitHub</a></li><li><a href="${REPO}/issues">${esc(UI.reportBug)}</a></li></ul></li>
      </ul>
    </nav>
    <div class="foot-bar"><p class="foot-legal">© 2026 Penny · MIT</p><p class="disclaimer">${UI.legalLine}</p><p><a href="privacy-rights.html#choices">${esc(UI.privacyChoices)}</a></p></div>
  </div>
</footer>`;
}

function render(page) {
  const url = urlFor("ru", page.slug);
  const isHome = page.slug === "index";
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        inLanguage: "ru",
        url,
        name: page.title,
        description: clip(page.desc),
        dateModified: "2026-12-16",
        isPartOf: { "@type": "WebSite", name: "Penny", url: `${ORIGIN}ru/` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Penny", item: `${ORIGIN}ru/` },
          ...(isHome ? [] : [{ "@type": "ListItem", position: 2, name: page.nav, item: url }]),
        ],
      },
    ],
  };
  const sections = page.sections
    .map((s, i) => {
      const id = s.id ?? `s${i + 1}`;
      return `<section aria-labelledby="${id}"><h2 id="${id}">${esc(s.h)}</h2>${s.html}</section>`;
    })
    .join("\n");
  return `${head(page)}
<body>
${header(page)}
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<main id="main" class="wrap trust-main">
  <nav class="trust-crumbs" aria-label="Навигационная цепочка"><a href="./">Главная</a>${isHome ? "" : `<span aria-hidden="true">/</span><span aria-current="page">${esc(page.nav)}</span>`}</nav>
  <h1>${esc(page.h1)}</h1>
  <p class="lead">${esc(page.lead)}</p>
  <p class="trust-meta"><span>Обновлено: <time datetime="2026-12-16">2026-12-16</time></span><span>Версия сайта: 1.0</span></p>
  <div class="trust-body">${sections}</div>
  <aside class="ru-full"><p>Это краткая русская версия. Полный текст и подробности: <a href="${hrefFor("en", page.slug)}">English ${esc(page.nav)}</a>.</p></aside>
  <div class="trust-end"><a href="${REPO}/issues/new/choose">Обратная связь</a><a href="trust.html">Центр доверия</a></div>
</main>
${footer()}
<script type="module" src="../theme.js?v=0.5.0-29"></script>
</body>
</html>
`;
}

for (const page of pages) write(`ru/${page.slug === "index" ? "index" : page.slug}.html`, render(page));

// Add hreflang=ru to the Hebrew and English twins.
for (const page of pages)
  for (const lang of ["he", "en"]) {
    const file = twin(lang, page.slug);
    const html = read(file);
    if (html.includes('hreflang="ru"')) continue;
    const link = `<link rel="alternate" hreflang="ru" href="${urlFor("ru", page.slug)}">\n</head>`;
    write(file, html.replace("</head>", link));
  }

// Sitemap: add the Russian pages and a Russian alternate to the he/en entries.
let sitemap = read("sitemap.xml");
const has = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
const alternates = (slug) =>
  ["he", "en", "ru"]
    .map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${urlFor(l, slug)}"/>\n`)
    .join("");
for (const page of pages) {
  const loc = urlFor("ru", page.slug);
  if (!has.has(loc)) {
    sitemap = sitemap.replace(
      "</urlset>",
      `  <url>\n    <loc>${loc}</loc>\n    <lastmod>2026-12-16</lastmod>\n${alternates(page.slug)}  </url>\n</urlset>`,
    );
    has.add(loc);
  }
  for (const lang of ["he", "en"]) {
    const twinLoc = urlFor(lang, page.slug);
    const re = new RegExp(`(<url>\\s*<loc>${twinLoc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</loc>[\\s\\S]*?)(\\s*</url>)`);
    const block = sitemap.match(re)?.[0] ?? "";
    if (block && !block.includes(`hreflang="ru" href="${loc}"`))
      sitemap = sitemap.replace(re, `$1\n    <xhtml:link rel="alternate" hreflang="ru" href="${loc}"/>$2`);
  }
}
write("sitemap.xml", sitemap);

// The Russian home now exists; point the 404 language link at it.
for (const file of ["404.html", "en/404.html"]) {
  const html = read(file);
  write(file, html.replace(/href="(\.\.\/)?ru\/trust\.html"/, 'href="$1ru/index.html"'));
}

console.log(`Built ${pages.length} Russian product pages, added hreflang and sitemap entries.`);
