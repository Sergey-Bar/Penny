// Full Russian translation pass. Mirrors website/en/**/*.html into website/ru/**, translating text and UI
// attributes, then adds hreflang and sitemap entries. Human-written ru pages (no data-machine marker) are kept.
//
//   node scripts/site/translate-ru.mjs --fetch            # translate missing text and write pages
//   node scripts/site/translate-ru.mjs                    # cache-only, used by site:build
//   node scripts/site/translate-ru.mjs --fetch --only features.html
//
// The cache in scripts/site/content/ru-translations.json makes the build network-free after the first pass.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installWriteRetry } from "../lib/fs-retry.mjs";
installWriteRetry();

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "../..");
const SITE = path.join(ROOT, "website");
const EN = path.join(SITE, "en");
const CACHE_FILE = path.join(HERE, "content/ru-translations.json");
const ORIGIN = "https://sergey-bar.github.io/Penny/";
const args = process.argv.slice(2);
const FETCH = args.includes("--fetch");
const ONLY = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const PREFIX = args.includes("--prefix") ? args[args.indexOf("--prefix") + 1] : null;
const BATCH = 15;
const MARK = "\n@@PENNYSEG@@\n";
const SKIP = new Set(["code", "pre", "kbd", "samp", "math", "textarea"]);
// These pages have a full English original and must be full Russian pages, not the earlier concise landing.
const FORCE = new Set([
  "index.html",
  "features.html",
  "install.html",
  "docs.html",
  "calculators.html",
  "faq.html",
  "help.html",
  "benefits.html",
  "compare.html",
  "guides.html",
]);

const rawCache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) : {};
// Cache keys are line-ending-normalized so a CRLF checkout and an LF checkout share the same translations.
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
  let out = html
    .replace(/<script[\s\S]*?<\/script[^>]*>/gi, keep)
    .replace(/<style[\s\S]*?<\/style[^>]*>/gi, keep)
    .replace(/<!--[\s\S]*?-->/g, keep);
  return { out, blocks };
};
const restore = (html, blocks) => html.replace(/\u0000B(\d+)\u0000/g, (_m, i) => blocks[Number(i)]);

const META_TEXT = new Set(["og:title", "og:description", "twitter:title", "twitter:description"]);
// Short UI labels that would otherwise be skipped because they have no spaces.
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
      /^data-(?:calc-target|default|src|href|id|key|type|lang|theme|panel|field|out|live|count|count-suffix|reveal|hub|variant|live|tests-open)$/.test(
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
  const primary = "https://translate.googleapis.com/translate_a/single?client=at&sl=en&tl=ru&dt=t";
  const alt = "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=ru";
  for (let attempt = 0; attempt < 8; attempt++) {
    const useAlt = attempt % 2 === 1;
    const res = useAlt
      ? await fetch(`${alt}&q=${encodeURIComponent(q)}`)
      : await fetch(primary, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ q }),
        });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 15_000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`translate: HTTP ${res.status}`);
    const json = await res.json();
    const text = useAlt
      ? Array.isArray(json)
        ? json.join("")
        : ""
      : (json?.[0] ?? []).map((part) => part?.[0] ?? "").join("");
    const parts = text.split("@@PENNYSEG@@");
    if (parts.length === texts.length) return parts.map((p) => p.trim());
    // The delimiter did not survive: fall back to smaller batches.
    if (texts.length === 1) throw new Error("translate: delimiter lost on a single segment");
    const mid = Math.ceil(texts.length / 2);
    return [...(await fetchBatch(texts.slice(0, mid))), ...(await fetchBatch(texts.slice(mid)))];
  }
  throw new Error("translate: rate-limited after retries");
}

async function translate(segs) {
  const missing = [...new Set(segs.map((s) => s.core).filter((core) => !(core in cache)))];
  if (missing.length && !FETCH) {
    console.warn(
      `translate: ${missing.length} segment(s) missing from the cache; keeping the English text for this build`,
    );
    for (const core of missing) {
      console.warn(`translate: missing -> ${JSON.stringify(core.slice(0, 160))}`);
      cache[core] = core;
    }
    return;
  }
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const out = await fetchBatch(batch);
    batch.forEach((core, j) => (cache[core] = out[j]));
    if ((i / BATCH) % 5 === 0) fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0) + "\n");
    await new Promise((r) => setTimeout(r, 400));
  }
  if (missing.length) fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0) + "\n");
}

const ruUrl = (rel) => `${ORIGIN}ru/${rel === "index.html" ? "" : rel}`;
const enUrl = (rel) => `${ORIGIN}en/${rel === "index.html" ? "" : rel}`;
const heUrl = (rel) => `${ORIGIN}${rel === "index.html" ? "" : rel}`;

function finish(html, rel, blocks) {
  const depth = rel.split("/").length - 1;
  const enHref = `${"../".repeat(depth + 1)}en/${rel === "index.html" ? "" : rel}`;
  const note =
    `<p class="mt-note" style="margin:28px 0 0;padding:12px 14px;border:1px solid var(--line);border-radius:12px;color:var(--ink-3);font-size:.85rem">` +
    `Автоматический перевод. <a href="${enHref}">Полная версия на английском</a>.</p>`;
  let out = html;
  out = out.replace(/<html\b([^>]*)>/i, (_m, attrs) => {
    const clean = attrs.replace(/\slang="[^"]*"|\sdir="[^"]*"|\sdata-machine="[^"]*"/g, "");
    return `<html lang="ru" dir="ltr" data-machine="1"${clean}>`;
  });
  out = out.replaceAll(`${ORIGIN}en/${rel === "index.html" ? "" : rel}`, ruUrl(rel));
  out = out.replaceAll(`${ORIGIN}en/`, `${ORIGIN}ru/`);
  out = out.replaceAll("../en/", "../ru/");
  // Keep product and platform names; Google sometimes transliterates them.
  for (const [from, to] of [
    ["Пенни", "Penny"],
    ["пенни.localhost", "penny.localhost"],
    ["пенни", "Penny"],
    ["Privacy & security", "Конфиденциальность и безопасность"],
    ["Privacy &amp; security", "Конфиденциальность и безопасность"],
    ["ГитХаб", "GitHub"],
    ["Докер", "Docker"],
    ["Оллама", "Ollama"],
    ["Телеграм", "Telegram"],
    ["МИТ", "MIT"],
    ["МакОС", "macOS"],
    ["Виндоус", "Windows"],
    ["Линукс", "Linux"],
  ])
    out = out.replaceAll(from, to);
  // Machine translation is literal in a few navigation and footer labels; use the product wording instead.
  for (const [from, to] of [
    ["Особенности", "Возможности"],
    ["Знания", "База знаний"],
    ["Деньги на столе", "Деньги, которые ждут"],
    ["Чистая стоимость и цели", "Капитал и цели"],
    ["Быт и бизнес", "Домохозяйство и бизнес"],
    ["Рабочий стол, Docker и телефон", "Компьютер, Docker и телефон"],
    ["Сопоставьте систему", "Системная"],
    ["Трастовое и юридическое право", "Доверие и право"],
    ["Трастовое и юридическое", "Доверие и право"],
    ["Трастовый центр", "Центр доверия"],
    ["Загрузите и установите", "Скачать и установить"],
    ["Поднимитесь вверх", "RiseUp"],
    ["Бритье", "Shavve"],
    ["Манитор", "Moneytor"],
    ["Эксель", "Excel"],
    ["английский", "English"],
    ["ША-256", "SHA-256"],
    ["Ша-256", "SHA-256"],
    [">Окна<", ">Windows<"],
    ["Яблочный кремний", "Apple Silicon"],
    ["яблочный кремний", "Apple Silicon"],
    ["Интел", "Intel"],
    ["Электрон", "Electron"],
    ["Реагировать 19", "React 19"],
    ["Реагировать", "React"],
    ["пенни.дб", "penny.db"],
    ["Грэмми", "grammy"],
    ["маршрут.ts", "route.ts"],
    ["источник/сервер", "src/server"],
    ["ПОЛУЧИТЬ", "GET"],
    ["студия", "stdio"],
    ["Клод", "Claude"],
    ["Местный ИИ", "Локальный AI"],
    ["Хост, источник, блокировка", "Хост, origin, блокировка"],
    ["Telegram-серверы", "Серверы Telegram"],
    ["Синхронизация, правила, статистика", "Данные и правила"],
    ["Локальный ИИ, если выбран", "Локальный AI"],
    ["Синхронизация только для чтения", "Только чтение"],
    ["Синхронизация, только чтение", "Только чтение"],
    ["Поставщик облачного ИИ", "Облачный AI"],
    ["Сообщения на ваш телефон", "Сообщения"],
    ["Claude или любой клиент MCP", "Claude / MCP"],
    ["Папка резервного копирования", "Папка бэкапа"],
    ["Секреты PostgreSQL, AES-256-GCM", "PostgreSQL, AES-256-GCM"],
    [">О</a>", ">О проекте</a>"],
    [">Контакт</a>", ">Контакты</a>"],
    [">Интерес<", ">Проценты<"],
    [">Хочет<", ">Желания<"],
    [">Сохранение<", ">Сбережения<"],
    [">Чистая прибыль<", ">Чистый доход<"],
    ["Deeper:", "Подробнее:"],
    ['aria-label="Свет"', 'aria-label="Светлая"'],
    ['title="Свет"', 'title="Светлая"'],
    [">Свет<", ">Светлая<"],
    ['aria-label="Темный"', 'aria-label="Тёмная"'],
    ['title="Темный"', 'title="Тёмная"'],
    [">Темный<", ">Тёмная<"],
  ])
    out = out.replaceAll(from, to);
  // The copied footer brand has one alternate-language link; on Russian pages it should offer English, not Hebrew.
  out = out.replace(
    /(<div class="foot-brand">[\s\S]*?)<a [^>]*hreflang="he"[^>]*>עברית<\/a>/,
    (_m, pre) => `${pre}<a href="${enHref}" hreflang="en" lang="en">English</a>`,
  );
  out = out.replace(
    /<meta property="og:locale" content="[^"]*">/,
    '<meta property="og:locale" content="ru_RU">',
  );
  out = out.replaceAll('data-kind-reference="Ссылка"', 'data-kind-reference="Справочник"');
  out = out.replaceAll('data-kind-term="Срок"', 'data-kind-term="Термин"');
  out = out.replace(
    /<meta property="og:locale:alternate" content="[^"]*">/g,
    (_m, offset) => `<meta property="og:locale:alternate" content="${offset ? "he_IL" : "en_US"}">`,
  );
  const links = [
    ["he", heUrl(rel)],
    ["en", enUrl(rel)],
    ["ru", ruUrl(rel)],
    ["x-default", heUrl(rel)],
  ]
    .map(([hreflang, href]) => `<link rel="alternate" hreflang="${hreflang}" href="${href}">`)
    .join("\n");
  out = out.replace(/<link rel="alternate" hreflang="(?:he|en|ru|x-default)"[^>]*>\r?\n?/g, "");
  out = out.replace("</head>", `${links}\n</head>`);
  out = out.replace(/("inLanguage"\s*:\s*)"en"/g, '$1"ru"');
  // Point the copied language switcher at the right trees and mark Russian as current.
  // Nested pages (calculators/<slug>.html) sit one directory deeper, so prefix one more "../".
  const relDepth = rel.split("/").length;
  const rootUp = "../".repeat(relDepth);
  const base = rel.split("/").pop();
  const relHe = rel === "index.html" ? "../" : `${rootUp}${rel}`;
  const relEn = rel === "index.html" ? "../en/" : `${rootUp}en/${rel}`;
  const relRu = rel === "index.html" ? "./" : base;
  for (const [lang, href] of [
    ["he", relHe],
    ["en", relEn],
    ["ru", relRu],
  ])
    out = out.replace(
      new RegExp(`(<a[^>]*data-lang="${lang}"[^>]*href=")[^"]*(")`, "g"),
      `$1${href}$2`,
    );
  out = out.replace(/(<a[^>]*data-lang="(?:he|en|ru)"[^>]*?) aria-current="true"/g, "$1");
  out = out.replace(/(<a[^>]*data-lang="ru"[^>]*?)(>)/g, '$1 aria-current="true"$2');
  out = out.replace(/<span data-lang-value>[^<]*<\/span>/g, "<span data-lang-value>Русский</span>");
  out = out.replaceAll('data-locale="en"', 'data-locale="ru"');
  // Keep a space between a bold label and the Russian word that follows it.
  out = out.replace(/<\/b>(?=[А-Яа-яЁё])/g, "</b> ");
  out = out.replaceAll("не связанный с ваше имя", "не связанный с вашим именем");
  out = out.replaceAll("</b><span>", "</b> <span>");
  out = out.replaceAll(
    "не лицензированная финансовая компания. информационная служба.",
    "не лицензированная финансовая информационная служба.",
  );
  // The Russian catalogue is a concise page; deep links go straight to the translated calculator.
  const calcPrefix = `${"../".repeat(depth)}calculators/`;
  out = out.replace(/href="calculators\.html#([A-Za-z0-9]+)"/g, (m, id) =>
    CALC_SLUG[id] && fs.existsSync(path.join(SITE, "ru/calculators", `${CALC_SLUG[id]}.html`))
      ? `href="${calcPrefix}${CALC_SLUG[id]}.html"`
      : m,
  );
  if (!out.includes('class="mt-note"')) out = out.replace("</main>", `${note}\n</main>`);
  return restore(out, blocks);
}

const files = walk(EN)
  .filter((rel) => !ONLY || rel === ONLY)
  .filter((rel) => !PREFIX || rel.startsWith(PREFIX));
let done = 0;
for (const rel of files) {
  if (rel === "docs-pip-assistant.html") {
    // Retired reference page: keep a Russian noindex redirect alongside the Hebrew and English ones.
    const target = `${ORIGIN}ru/docs-ai-and-mcp.html`;
    const html = `<!doctype html>\n<html lang="ru" dir="ltr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Помощник переехал · Penny</title>\n<link rel="canonical" href="${target}">\n<meta name="robots" content="noindex,follow">\n<meta http-equiv="refresh" content="0; url=${target}">\n<script>location.replace(${JSON.stringify(target)});</script>\n</head>\n<body>\n<p>Страница переехала: <a href="${target}">AI и MCP</a></p>\n<footer><a href="trust.html">Центр доверия</a></footer>\n</body>\n</html>\n`;
    fs.writeFileSync(path.join(SITE, "ru", rel), html);
    continue;
  }
  const target = path.join(SITE, "ru", rel);
  if (fs.existsSync(target)) {
    const existing = fs.readFileSync(target, "utf8");
    if (!existing.includes('data-machine="1"') && !FORCE.has(rel)) continue; // keep human trust/legal pages
  }
  const enHtml = fs.readFileSync(path.join(EN, rel), "utf8").replace(/\r\n/g, "\n");
  const { out: protectedHtml, blocks } = protect(enHtml);
  const { html: marked, segs } = extract(protectedHtml);
  await translate(segs);
  let html = marked
    .replace(/\u0001T(\d+)\u0001/g, (_m, id) => cache[segs[Number(id)].core].replace(/\s+/g, " "))
    .replace(/\u0001A(\d+)\u0001/g, (_m, id) => cache[segs[Number(id)].core].replace(/\s+/g, " "));
  html = finish(html, rel, blocks);
  const full = path.join(SITE, "ru", rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html);
  done++;
  if (done % 10 === 0) console.log(`translate: ${done}/${files.length} pages`);
}

// Add hreflang=ru to the Hebrew/English twins and extend the sitemap for every Russian page.
const allRu = walk(path.join(SITE, "ru"));
let sitemap = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
const locs = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
for (const rel of allRu) {
  // Flat calculator files and the demo are noindex; 404 is not a page. None belongs in the sitemap.
  if (rel === "404.html" || /^calculator-/.test(rel) || rel.startsWith("demo/")) continue;
  const ru = ruUrl(rel);
  if (!locs.has(ru)) {
    const alt = ["he", "en", "ru"]
      .map(
        (l) =>
          `    <xhtml:link rel="alternate" hreflang="${l}" href="${l === "he" ? heUrl(rel) : l === "en" ? enUrl(rel) : ru}"/>\n`,
      )
      .join("");
    sitemap = sitemap.replace(
      "</urlset>",
      `  <url>\n    <loc>${ru}</loc>\n    <lastmod>2026-12-16</lastmod>\n${alt}  </url>\n</urlset>`,
    );
    locs.add(ru);
  }
  for (const loc of [heUrl(rel), enUrl(rel)]) {
    const re = new RegExp(`(<url>\\s*<loc>${escRe(loc)}</loc>[\\s\\S]*?)(\\s*</url>)`);
    const block = sitemap.match(re)?.[0] ?? "";
    if (block && !block.includes(`hreflang="ru" href="${ru}"`))
      sitemap = sitemap.replace(
        re,
        `$1\n    <xhtml:link rel="alternate" hreflang="ru" href="${ru}"/>$2`,
      );
  }
  for (const file of [rel, `en/${rel}`]) {
    const twinPath = path.join(SITE, file);
    if (!fs.existsSync(twinPath)) continue;
    const html = fs.readFileSync(twinPath, "utf8");
    if (html.includes('hreflang="ru"')) continue;
    fs.writeFileSync(
      twinPath,
      html.replace("</head>", `<link rel="alternate" hreflang="ru" href="${ru}">\n</head>`),
    );
  }
}
// Remove any flat calculator, demo or 404 entries a previous run added.
sitemap = sitemap.replace(
  /  <url>\s*<loc>https:\/\/sergey-bar\.github\.io\/Penny\/ru\/(?:calculator-[^<]+|demo\/[^<]+|404\.html|docs-pip-assistant\.html)<\/loc>[\s\S]*?<\/url>\n/g,
  "",
);
fs.writeFileSync(path.join(SITE, "sitemap.xml"), sitemap);

console.log(
  `translate: ${done} pages written; ${Object.keys(cache).length} cached segments; ${allRu.length} Russian pages.`,
);
