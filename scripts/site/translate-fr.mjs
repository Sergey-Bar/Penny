// Full French translation pass (ADR/site plan). Mirrors website/en/**/*.html into website/fr/**,
// translating text and UI attributes, then adds hreflang=fr to every twin, extends the sitemap,
// translates the What's New RSS feed and adds French entries to the docs search index.
//
//   node scripts/site/translate-fr.mjs --fetch             # translate missing text and write pages
//   node scripts/site/translate-fr.mjs                     # cache-only; a missing segment fails the build
//   node scripts/site/translate-fr.mjs --fetch --only features.html
//
// The cache in scripts/site/content/fr-translations.json makes the build network-free after the first pass.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installWriteRetry } from "../lib/fs-retry.mjs";
installWriteRetry();

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "../..");
const SITE = path.join(ROOT, "website");
const EN = path.join(SITE, "en");
const FR = path.join(SITE, "fr");
const CACHE_FILE = path.join(HERE, "content/fr-translations.json");
const ORIGIN = "https://sergey-bar.github.io/Penny/";
const args = process.argv.slice(2);
const FETCH = args.includes("--fetch");
const ONLY = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const BATCH = Number(process.env.PENNY_TRANSLATE_BATCH || 18);
const MARK = "\n@@PENNYSEG@@\n";
const SKIP = new Set(["code", "pre", "kbd", "samp", "math", "textarea"]);

const rawCache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) : {};
const cache = Object.fromEntries(
  Object.entries(rawCache).map(([k, v]) => [k.replace(/\r\n?/g, "\n"), v]),
);
const { CALCULATORS } = await import(new URL("./content/calculators.mjs", import.meta.url).href);
const CALC_SLUG = Object.fromEntries(CALCULATORS.map((c) => [c.id, c.slug]));
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const walk = (dir, base = "") =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return walk(full, rel);
    return entry.name.endsWith(".html") ? [rel] : [];
  });

const protect = (html) => {
  const blocks = [];
  const keep = (m) => `\u0000B${blocks.push(m) - 1}\u0000`;
  const out = html
    .replace(/<script[\s\S]*?<\/script[^>]*>/gi, keep)
    .replace(/<style[\s\S]*?<\/style[^>]*>/gi, keep)
    .replace(/<!--[\s\S]*?-->/g, keep);
  return { out, blocks };
};
const restore = (html, blocks) => html.replace(/\u0000B(\d+)\u0000/g, (_m, i) => blocks[Number(i)]);

const META_TEXT = new Set(["og:title", "og:description", "twitter:title", "twitter:description"]);
const UI_TEXT_ATTRS = new Set([
  "data-results-label",
  "data-searching-label",
  "data-empty-label",
  "data-kind-guide",
  "data-kind-reference",
  "data-kind-answer",
  "data-kind-learn",
  "data-kind-calculator",
  "data-kind-term",
  "data-kind-legal",
  "data-docs-suggest",
]);
const shouldTranslateAttr = (name, value, tag) => {
  if (!/[A-Za-z]/.test(value)) return false;
  if (UI_TEXT_ATTRS.has(name)) return true;
  if (["alt", "aria-label", "aria-description", "title", "placeholder"].includes(name)) return true;
  if (name === "value" && /^<input\b/i.test(tag)) return true;
  if (name === "content" && /^<meta\b/i.test(tag)) {
    const k = tag.match(/\b(?:name|property)="([^"]+)"/i)?.[1] ?? "";
    return k === "description" || META_TEXT.has(k);
  }
  if (name.startsWith("data-")) {
    if (
      /^data-(?:calc-target|default|src|href|id|key|type|lang|theme|panel|field|out|live|count|count-suffix|reveal|hub|variant|tests-open)$/.test(
        name,
      )
    )
      return false;
    return value.length > 12 && /\s/.test(value.trim());
  }
  return false;
};

function extract(html) {
  const segs = [];
  const clipped = html.split(/(<[^>]*>)/);
  let skip = 0;
  const out = clipped
    .map((part) => {
      if (part.startsWith("<")) {
        const name = part.match(/^<\/?([a-zA-Z0-9-]+)/)?.[1]?.toLowerCase();
        if (name) {
          if (part.startsWith("</")) {
            if (SKIP.has(name)) skip = Math.max(0, skip - 1);
          } else if (SKIP.has(name) && !part.endsWith("/>")) skip++;
        }
        if (skip > 0 && !/^<\/?(?:code|pre|kbd|samp|svg|math|textarea)\b/i.test(part)) return part;
        return part.replace(/(\s)([a-zA-Z-:]+)="([^"]*)"/g, (all, sp, name, value) => {
          if (skip > 0 || !shouldTranslateAttr(name, value, part)) return all;
          const core = value.trim().replace(/\r\n?/g, "\n");
          if (!/[A-Za-z]/.test(core)) return all;
          const id = segs.push({ core }) - 1;
          return `${sp}${name}="\u0001A${id}\u0001"`;
        });
      }
      if (skip > 0) return part;
      if (part.includes("\u0000") || part.includes("\u0001")) return part;
      const lead = part.match(/^\s*/)[0];
      const trail = part.match(/\s*$/)[0];
      const core = part.slice(lead.length, part.length - trail.length).replace(/\r\n?/g, "\n");
      if (!/[A-Za-z]/.test(core) || core.includes("\u0001")) return part;
      const id = segs.push({ core }) - 1;
      return `${lead}\u0001T${id}\u0001${trail}`;
    })
    .join("");
  return { html: out, segs };
}

async function fetchBatch(texts) {
  const q = texts.join(MARK);
  const primary = "https://translate.googleapis.com/translate_a/single?client=at&sl=en&tl=fr&dt=t";
  const alt = "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=fr";
  for (let attempt = 0; attempt < 10; attempt++) {
    const useAlt = attempt % 2 === 1;
    let res;
    try {
      res = useAlt
        ? await fetch(`${alt}&q=${encodeURIComponent(q)}`)
        : await fetch(primary, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ q }),
          });
    } catch (error) {
      if (attempt === 9) throw error;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, Math.min(30_000, 5000 * (attempt + 1))));
      continue;
    }
    if (!res.ok) {
      if (attempt === 9) throw new Error(`translate: HTTP ${res.status}`);
      continue;
    }
    const json = await res.json();
    const text = useAlt
      ? Array.isArray(json)
        ? json.join("")
        : ""
      : (json?.[0] ?? []).map((part) => part?.[0] ?? "").join("");
    const parts = text.split("@@PENNYSEG@@");
    if (parts.length === texts.length) return parts.map((p) => p.trim());
    if (texts.length === 1) {
      if (attempt === 9) throw new Error("translate: delimiter lost on a single segment");
      continue;
    }
    const mid = Math.ceil(texts.length / 2);
    return [...(await fetchBatch(texts.slice(0, mid))), ...(await fetchBatch(texts.slice(mid)))];
  }
  throw new Error("translate: rate-limited after retries");
}

async function translateSegments(cores) {
  const missing = [...new Set(cores.filter((core) => !(core in cache)))];
  if (missing.length && !FETCH) {
    throw new Error(
      `translate-fr: ${missing.length} segment(s) missing from the French cache; run with --fetch`,
    );
  }
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const out = await fetchBatch(batch);
    batch.forEach((core, j) => (cache[core] = out[j]));
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0) + "\n");
    if (i % (BATCH * 10) === 0)
      console.log(`translate-fr: ${Math.min(i + BATCH, missing.length)}/${missing.length}`);
    await new Promise((r) => setTimeout(r, 60));
  }
}

const frUrl = (rel) => `${ORIGIN}fr/${rel === "index.html" ? "" : rel}`;
const enUrl = (rel) => `${ORIGIN}en/${rel === "index.html" ? "" : rel}`;
const heUrl = (rel) => `${ORIGIN}${rel === "index.html" ? "" : rel}`;
const ruUrl = (rel) => `${ORIGIN}ru/${rel === "index.html" ? "" : rel}`;

function alternatesFor(rel) {
  return [
    ["he", heUrl(rel)],
    ["en", enUrl(rel)],
    ["ru", ruUrl(rel)],
    ["fr", frUrl(rel)],
    ["x-default", heUrl(rel)],
  ]
    .map(([hreflang, href]) => `<link rel="alternate" hreflang="${hreflang}" href="${href}">`)
    .join("\n");
}

function setAlternates(html, rel) {
  let out = html.replace(
    /<link rel="alternate" hreflang="(?:he|en|ru|fr|x-default)"[^>]*>\r?\n?/g,
    "",
  );
  return out.replace("</head>", `${alternatesFor(rel)}\n</head>`);
}

function switchHrefs(rel, tree) {
  const depth = rel.split("/").length - 1; // dirs below the language root
  const up = "../".repeat(depth + (tree === "he" ? 0 : 1));
  const file = rel === "index.html" ? "" : rel;
  const currentDir = rel.includes("/") ? `${rel.slice(0, rel.lastIndexOf("/") + 1)}` : "";
  const currentBase = rel.slice(rel.lastIndexOf("/") + 1);
  const sameTreeCurrent = depth > 0 ? currentBase : rel === "index.html" ? "./" : rel;
  return {
    he: tree === "he" && depth === 0 ? sameTreeCurrent : `${up}${file}` || `${up}`,
    en: tree === "en" && rel === "index.html" ? "./" : `${up}en/${file}`,
    ru: tree === "ru" && rel === "index.html" ? "./" : `${up}ru/${file}`,
    fr: tree === "fr" && rel === "index.html" ? "./" : `${up}fr/${file}`,
  };
}

function applySwitch(html, rel, currentLang, tree) {
  const hrefs = switchHrefs(rel, tree);
  let out = html;
  for (const lang of ["he", "en", "ru", "fr"]) {
    out = out.replace(
      new RegExp(`(<a[^>]*data-lang="${lang}"[^>]*?)(\\shref=")[^"]*(")`, "g"),
      `$1$2${hrefs[lang]}$3`,
    );
  }
  // Every lang-switch block gets a French option if it does not have one yet.
  out = out.replace(
    /(<div class="lang-switch"[^>]*>)([\s\S]*?)(<\/div>)/g,
    (all, open, body, close) => {
      const updated = body.includes('data-lang="fr"')
        ? body
        : `${body}<a data-lang="fr" href="${hrefs.fr}" hreflang="fr" lang="fr">Français</a>`;
      return `${open}${updated}${close}`;
    },
  );
  // Mark only the current language.
  out = out.replace(/(<a[^>]*data-lang="(?:he|en|ru|fr)"[^>]*?)\saria-current="true"/g, "$1");
  out = out.replace(
    new RegExp(`(<a[^>]*data-lang="${currentLang}"[^>]*?)(>)`),
    '$1 aria-current="true"$2',
  );
  return out;
}

const TITLE_OVERRIDES = {
  "contact.html": "Contacter Penny · Penny",
  "guide-connect-the-telegram-bot.html": "Comment connecter le bot Telegram — Guide · Penny",
  "calculators/leaseBuy.html": "Louer ou acheter une voiture — calculatrice · Penny",
  "calculators/rent-buy.html": "Louer ou acheter un logement — calculatrice · Penny",
};

function finishFr(html, rel, blocks) {
  const depth = rel.split("/").length - 1;
  let out = html;
  if (TITLE_OVERRIDES[rel]) {
    const enTitle = html.match(/<title>([\s\S]*?)<\/title>/)?.[1];
    if (enTitle) {
      for (const pattern of [
        new RegExp(`<title>[\\s\\S]*?</title>`),
        /<meta property="og:title" content="[^"]*">/,
        /<meta name="twitter:title" content="[^"]*">/,
      ]) {
        out = out.replace(pattern, (m) =>
          m
            .replace(enTitle, TITLE_OVERRIDES[rel])
            .replace(/content="[^"]*"/, `content="${TITLE_OVERRIDES[rel]}"`),
        );
      }
    }
  }
  out = out.replace(/<html\b([^>]*)>/i, (_m, attrs) => {
    const clean = attrs.replace(/\slang="[^"]*"|\sdir="[^"]*"|\sdata-machine="[^"]*"/g, "");
    return `<html lang="fr" dir="ltr"${clean}>`;
  });
  out = out.replaceAll(`${ORIGIN}en/${rel === "index.html" ? "" : rel}`, frUrl(rel));
  out = out.replaceAll(`${ORIGIN}en/`, `${ORIGIN}fr/`);
  out = out.replaceAll("../en/", "../fr/");
  // Keep product/platform names as written in the English source.
  for (const [from, to] of [
    ["Pénny", "Penny"],
    ["pénny.localhost", "penny.localhost"],
    ["GitHub", "GitHub"],
    ["Docker", "Docker"],
    ["Ollama", "Ollama"],
    ["Telegram", "Telegram"],
    ["Windows", "Windows"],
    ["Linux", "Linux"],
    ["macOS", "macOS"],
    ["Penny", "Penny"],
  ]) {
    if (from !== to) out = out.replaceAll(from, to);
  }
  out = out.replace(
    /<meta property="og:locale" content="[^"]*">/,
    '<meta property="og:locale" content="fr_FR">',
  );
  out = out.replace(
    /<meta property="og:locale:alternate" content="[^"]*">/g,
    (_m, offset) => `<meta property="og:locale:alternate" content="${offset ? "he_IL" : "en_US"}">`,
  );
  out = setAlternates(out, rel);
  out = out.replace(/("inLanguage"\s*:\s*)"en"/g, '$1"fr"');
  out = applySwitch(out, rel, "fr", "fr");
  out = out.replace(
    /<span data-lang-value>[^<]*<\/span>/g,
    "<span data-lang-value>Français</span>",
  );
  out = out.replaceAll('data-locale="en"', 'data-locale="fr"');
  const calcPrefix = `${"../".repeat(depth)}calculators/`;
  out = out.replace(/href="calculators\.html#([A-Za-z0-9]+)"/g, (m, id) =>
    CALC_SLUG[id] && fs.existsSync(path.join(FR, "calculators", `${CALC_SLUG[id]}.html`))
      ? `href="${calcPrefix}${CALC_SLUG[id]}.html"`
      : m,
  );
  return restore(out, blocks);
}

const files = walk(EN).filter((rel) => !ONLY || rel === ONLY);
let done = 0;
for (const rel of files) {
  if (rel === "docs-pip-assistant.html") {
    const target = `${ORIGIN}fr/docs-ai-and-mcp.html`;
    const html = `<!doctype html>\n<html lang="fr" dir="ltr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>L’assistant a déménagé · Penny</title>\n<link rel="canonical" href="${target}">\n<meta name="robots" content="noindex,follow">\n<meta http-equiv="refresh" content="0; url=${target}">\n<script>location.replace(${JSON.stringify(target)});</script>\n</head>\n<body>\n<p>Cette page a déménagé : <a href="${target}">IA et MCP</a></p>\n<footer><a href="trust.html">Centre de confiance</a></footer>\n</body>\n</html>\n`;
    fs.mkdirSync(path.dirname(path.join(FR, rel)), { recursive: true });
    fs.writeFileSync(path.join(FR, rel), html);
    continue;
  }
  const enHtml = fs.readFileSync(path.join(EN, rel), "utf8").replace(/\r\n/g, "\n");
  const { out: protectedHtml, blocks } = protect(enHtml);
  const { html: marked, segs } = extract(protectedHtml);
  await translateSegments(segs.map((s) => s.core));
  let html = marked
    .replace(/\u0001T(\d+)\u0001/g, (_m, id) => cache[segs[Number(id)].core].replace(/\s+/g, " "))
    .replace(/\u0001A(\d+)\u0001/g, (_m, id) => cache[segs[Number(id)].core].replace(/\s+/g, " "));
  html = finishFr(html, rel, blocks);
  const full = path.join(FR, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html);
  done++;
  if (done % 20 === 0) console.log(`translate-fr: ${done}/${files.length} pages`);
}

// Translate the What's New RSS feed.
if (!ONLY) {
  const enXmlPath = path.join(SITE, "en", "whats-new.xml");
  if (fs.existsSync(enXmlPath)) {
    const enXml = fs.readFileSync(enXmlPath, "utf8").replace(/\r\n/g, "\n");
    const parts = enXml.split(/(<[^>]+>)/);
    const texts = [];
    const indices = [];
    parts.forEach((part, index) => {
      if (part.startsWith("<")) return;
      const lead = part.match(/^\s*/)[0];
      const trail = part.match(/\s*$/)[0];
      const core = part.slice(lead.length, part.length - trail.length);
      if (!/[A-Za-z]{2}/.test(core)) return;
      texts.push(core);
      indices.push({ index, lead, trail });
    });
    await translateSegments(texts);
    indices.forEach(({ index, lead, trail }, j) => {
      parts[index] = `${lead}${cache[texts[j]]}${trail}`;
    });
    let xml = parts.join("");
    xml = xml.replaceAll(`${ORIGIN}en/`, `${ORIGIN}fr/`);
    xml = xml.replace(/<language>en<\/language>/, "<language>fr</language>");
    fs.writeFileSync(path.join(FR, "whats-new.xml"), xml);
  }
}

// Update every twin (he/en/ru/fr) with hreflang=fr and the French switcher option.
if (!ONLY) {
  const trees = [
    ["he", SITE],
    ["en", path.join(SITE, "en")],
    ["ru", path.join(SITE, "ru")],
    ["fr", FR],
  ];
  for (const [tree, dir] of trees) {
    if (!fs.existsSync(dir)) continue;
    for (const rel of walk(dir)) {
      const file = path.join(dir, rel);
      let html = fs.readFileSync(file, "utf8");
      if (/^google.*\.html$/.test(rel)) continue;
      let changed = false;
      if (!html.includes(`hreflang="fr" href="${frUrl(rel)}"`)) {
        html = setAlternates(html, rel);
        changed = true;
      }
      const updated = applySwitch(html, rel, tree, tree);
      if (updated !== html) {
        html = updated;
        changed = true;
      }
      if (changed) fs.writeFileSync(file, html);
    }
  }
}

// Extend the sitemap with fr entries and add fr alternates to every existing entry.
if (!ONLY) {
  const allFr = walk(FR);
  let sitemap = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
  const locs = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
  const lastmodFor = (rel) => {
    const heEntry = new RegExp(
      `<url>\\s*<loc>${escRe(heUrl(rel))}</loc>\\s*<lastmod>([^<]+)</lastmod>`,
    ).exec(sitemap);
    return heEntry?.[1] ?? "2026-12-22";
  };
  for (const rel of allFr) {
    if (rel === "404.html" || /^calculator-/.test(rel) || rel.startsWith("demo/")) continue;
    const fr = frUrl(rel);
    if (!locs.has(fr)) {
      const alt = ["he", "en", "ru", "fr"]
        .map(
          (l) =>
            `    <xhtml:link rel="alternate" hreflang="${l}" href="${
              l === "he" ? heUrl(rel) : l === "en" ? enUrl(rel) : l === "ru" ? ruUrl(rel) : fr
            }"/>\n`,
        )
        .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${heUrl(rel)}"/>\n`)
        .join("");
      sitemap = sitemap.replace(
        "</urlset>",
        `  <url>\n    <loc>${fr}</loc>\n    <lastmod>${lastmodFor(rel)}</lastmod>\n${alt}  </url>\n</urlset>`,
      );
      locs.add(fr);
    }
    for (const loc of [heUrl(rel), enUrl(rel), ruUrl(rel)]) {
      const re = new RegExp(`(<url>\\s*<loc>${escRe(loc)}</loc>[\\s\\S]*?)(\\s*</url>)`);
      const block = sitemap.match(re)?.[0] ?? "";
      if (!block) continue;
      if (!block.includes(`hreflang="fr" href="${fr}"`)) {
        let updated = block.replace(
          /(<\/url>)$/,
          `    <xhtml:link rel="alternate" hreflang="fr" href="${fr}"/>\n$1`,
        );
        if (!updated.includes('hreflang="x-default"')) {
          updated = updated.replace(
            /(<\/url>)$/,
            `    <xhtml:link rel="alternate" hreflang="x-default" href="${heUrl(rel)}"/>\n$1`,
          );
        }
        sitemap = sitemap.replace(block, updated);
      }
    }
  }
  sitemap = sitemap.replace(
    /  <url>\s*<loc>https:\/\/sergey-bar\.github\.io\/Penny\/fr\/(?:calculator-[^<]+|demo\/[^<]+|404\.html|docs-pip-assistant\.html)<\/loc>[\s\S]*?<\/url>\n/g,
    "",
  );
  fs.writeFileSync(path.join(SITE, "sitemap.xml"), sitemap);
}

// Mirror English search-index entries into French, translating their fields from the same cache.
if (!ONLY) {
  const indexPath = path.join(SITE, "assets/docs-index.json");
  const index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
  index.pages = (index.pages ?? []).filter((p) => p.lang !== "fr");
  const enEntries = (index.pages ?? []).filter((p) => p.lang === "en");
  const frPages = new Set(walk(FR));
  const extra = [];
  for (const entry of enEntries) {
    const url = entry.url.split("#")[0];
    if (!frPages.has(url)) continue;
    extra.push(entry);
  }
  const fields = [];
  for (const entry of extra) {
    fields.push(entry.title, entry.desc, entry.section, ...(entry.headings ?? []));
    if (entry.kindLabel) fields.push(entry.kindLabel);
  }
  await translateSegments(
    fields.filter((value) => typeof value === "string" && /[A-Za-z]/.test(value)),
  );
  const tr = (value) => (typeof value === "string" && cache[value] ? cache[value] : value);
  for (const entry of extra) {
    index.pages.push({
      ...entry,
      title: tr(entry.title),
      desc: tr(entry.desc),
      section: tr(entry.section),
      kindLabel: entry.kindLabel ? tr(entry.kindLabel) : entry.kindLabel,
      headings: (entry.headings ?? []).map(tr),
      lang: "fr",
    });
  }
  index.pages.sort((a, b) => a.url.localeCompare(b.url) || a.lang.localeCompare(b.lang));
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 0) + "\n");
}

console.log(
  `translate-fr: ${done} pages written; ${Object.keys(cache).length} cached segments; ${fs.existsSync(FR) ? walk(FR).length : 0} French pages.`,
);
