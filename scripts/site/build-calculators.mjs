#!/usr/bin/env node
/**
 * WEB-01: compile the one pure calculator core and generate the public calculator pages.
 *
 *   node scripts/site/build-calculators.mjs
 *
 * The core is TypeScript compiled to AMD in `website/assets/calculators/core.js`; the page
 * controller is a small static file that loads it. No household data, no account, no upload.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const CORE_DIR = path.join(ROOT, "website", "assets", "calculators");
const CORE_FILE = path.join(CORE_DIR, "core.js");
const CONTROLLER_FILE = path.join(CORE_DIR, "calc.js");
const SITE = "https://sergey-bar.github.io/Penny";

function compile() {
  const result = spawnSync(
    process.execPath,
    [
      path.join(ROOT, "node_modules", "typescript", "lib", "tsc.js"),
      "-p",
      "tsconfig.calculators-site.json",
    ],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (result.status !== 0) {
    process.stderr.write(result.stdout ?? "");
    process.stderr.write(result.stderr ?? "");
    throw new Error("calculator core compilation failed");
  }
}

function loadCore() {
  const modules = new Map();
  const define = (name, deps, factory) => modules.set(name, { deps, factory });
  new Function("define", fs.readFileSync(CORE_FILE, "utf8"))(define);
  const cache = new Map();
  const requireModule = (name) => {
    if (cache.has(name)) return cache.get(name).exports;
    const entry = modules.get(name);
    if (!entry) throw new Error(`calculator core module not found: ${name}`);
    const exports = {};
    cache.set(name, { exports });
    const args = entry.deps.map((dep) =>
      dep === "require" ? requireModule : dep === "exports" ? exports : requireModule(dep),
    );
    entry.factory(...args);
    return exports;
  };
  return requireModule("lib/calculators/public");
}

const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function format(value, unit, locale) {
  if (typeof value === "string") return value;
  if (value == null) return locale === "he" ? "—" : "—";
  if (unit === "currency")
    return new Intl.NumberFormat(locale === "he" ? "he-IL" : "en-US", {
      style: "currency",
      currency: "ILS",
      maximumFractionDigits: 0,
    }).format(value);
  if (unit === "percent") return `${new Intl.NumberFormat(locale).format(value)}%`;
  if (unit === "months")
    return `${new Intl.NumberFormat(locale).format(value)} ${locale === "he" ? "חודשים" : "months"}`;
  if (unit === "years")
    return `${new Intl.NumberFormat(locale).format(value)} ${locale === "he" ? "שנים" : "years"}`;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}

function fieldsHtml(calculator, locale) {
  return calculator.fields
    .map((field) => {
      const label = locale === "he" ? field.label.he : field.label.en;
      const attrs = [
        `id="f-${escape(field.id)}"`,
        `name="${escape(field.id)}"`,
        `type="number"`,
        `value="${escape(field.defaultValue)}"`,
        `step="${escape(field.step ?? 1)}"`,
        `inputmode="decimal"`,
      ];
      if (field.min != null) attrs.push(`min="${escape(field.min)}"`);
      if (field.max != null) attrs.push(`max="${escape(field.max)}"`);
      return `<label class="calc-field" for="f-${escape(field.id)}"><span>${escape(label)}${field.kind === "percent" ? " (%)" : ""}</span><input ${attrs.join(" ")}></label>`;
    })
    .join("\n        ");
}

function resultHtml(output, labels, locale) {
  const label = (key) => {
    const entry = labels[key];
    if (!entry) return key;
    return locale === "he" ? entry.he : entry.en;
  };
  const rows = output.rows
    .map(
      (row) =>
        `<div class="calc-row"><dt>${escape(label(row.key))}</dt><dd>${escape(format(row.value, row.unit, locale))}</dd></div>`,
    )
    .join("\n          ");
  return `<p class="calc-primary"><span>${escape(label(output.primary.key))}</span><strong>${escape(format(output.primary.value, output.primary.unit, locale))}</strong></p>
        <dl class="calc-rows">
          ${rows}
        </dl>`;
}

function pageHtml(calculator, locale) {
  const he = locale === "he";
  const lang = he ? "he" : "en";
  const dir = he ? "rtl" : "ltr";
  const prefix = he ? ".." : "../..";
  const canonical = he
    ? `${SITE}/calculators/${calculator.slug}.html`
    : `${SITE}/en/calculators/${calculator.slug}.html`;
  const title = he
    ? `${calculator.labels[calculator.primaryKey]?.he ?? calculator.slug} — מחשבון · Penny`
    : `${calculator.labels[calculator.primaryKey]?.en ?? calculator.slug} — calculator · Penny`;
  const description = he ? calculator.assumptions[0].he : calculator.assumptions[0].en;
  const output = calculator.defaultOutput;
  const assumptions = calculator.assumptions
    .map((assumption) => `<li>${escape(he ? assumption.he : assumption.en)}</li>`)
    .join("\n          ");
  const sources = calculator.sources
    .map((source) =>
      source.url
        ? `<a href="${escape(source.url)}" rel="noreferrer">${escape(source.label)}</a>`
        : escape(source.label),
    )
    .join(" · ");
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: title.replace(/ — .*$/, ""),
    applicationCategory: "FinanceApplication",
    operatingSystem: "Any",
    url: canonical,
    inLanguage: lang,
    description,
    offers: { "@type": "Offer", price: "0", priceCurrency: "ILS" },
    isAccessibleForFree: true,
  });

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${escape(canonical)}">
<link rel="alternate" hreflang="he" href="${SITE}/calculators/${calculator.slug}.html">
<link rel="alternate" hreflang="en" href="${SITE}/en/calculators/${calculator.slug}.html">
<link rel="alternate" hreflang="x-default" href="${SITE}/calculators/${calculator.slug}.html">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${escape(canonical)}">
<script type="application/ld+json">${jsonLd}</script>
<link rel="stylesheet" href="${prefix}/assets/site-shell.css">
<style>
.calc-wrap{max-width:46rem;margin:0 auto;padding:2rem 1rem 4rem}
.calc-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr));gap:1rem;margin:1.5rem 0}
.calc-field{display:flex;flex-direction:column;gap:.35rem;font-weight:600}
.calc-field input{font:inherit;font-weight:400;padding:.65rem .75rem;border:1px solid var(--border,#c9c9d4);border-radius:.65rem;background:var(--surface,#fff);color:inherit}
.calc-result{border:1px solid var(--border,#c9c9d4);border-radius:1rem;padding:1rem 1.25rem;background:var(--surface,#fff)}
.calc-primary{display:flex;justify-content:space-between;gap:1rem;align-items:baseline;margin:0 0 .75rem;font-size:1.1rem}
.calc-primary strong{font-size:1.6rem}
.calc-row{display:flex;justify-content:space-between;gap:1rem;padding:.4rem 0;border-top:1px solid var(--border,#e4e4ec)}
.calc-row dt,.calc-row dd{margin:0}
.calc-note{color:var(--muted,#555);font-size:.95rem;line-height:1.6}
.calc-actions{display:flex;gap:.75rem;margin:1rem 0}
.calc-actions button{font:inherit;padding:.6rem 1.1rem;border-radius:999px;border:1px solid var(--border,#c9c9d4);background:transparent;color:inherit;cursor:pointer}
</style>
</head>
<body>
<a class="skip" href="#main">${he ? "דלג לתוכן" : "Skip to content"}</a>
<main id="main" class="calc-wrap">
  <p><a href="${prefix}/">Penny</a></p>
  <h1>${escape(he ? (calculator.labels[calculator.primaryKey]?.he ?? title) : (calculator.labels[calculator.primaryKey]?.en ?? title))}</h1>
  <p class="calc-note">${he ? "מחשבון מקומי. שום נתון לא נשלח לשום מקום, אין צורך בחשבון ואין העלאת קבצים. הערכה בלבד, לא ייעוץ פיננסי." : "A local calculator. Nothing leaves this page, no account is needed and no file is uploaded. An estimate only, not financial advice."}</p>
  <form class="calc-form" data-calculator="${escape(calculator.slug)}" data-locale="${lang}">
        ${fieldsHtml(calculator, lang)}
  </form>
  <div class="calc-actions"><button type="button" data-calc-reset>${he ? "ערכים לדוגמה" : "Example values"}</button></div>
  <div class="calc-result" id="calc-result" aria-live="polite">
    ${resultHtml(output, calculator.labels, lang)}
  </div>
  <h2>${he ? "הנחות" : "Assumptions"}</h2>
  <ul class="calc-note">
          ${assumptions}
  </ul>
  <p class="calc-note">${he ? "מקורות ותאריך בדיקה" : "Sources and checked date"}: ${sources} · ${escape(calculator.asOf)}</p>
</main>
<script src="${prefix}/assets/calculators/calc.js" defer></script>
</body>
</html>
`;
}

const CONTROLLER = `(function(){
  var modules=Object.create(null), cache=Object.create(null);
  window.define=function(name,deps,factory){modules[name]={deps:deps,factory:factory};};
  function req(name){
    if(cache[name]) return cache[name].exports;
    var m=modules[name]; if(!m) throw new Error("module "+name);
    var exp={}; cache[name]={exports:exp};
    var args=m.deps.map(function(d){return d==="require"?req:d==="exports"?exp:req(d);});
    m.factory.apply(null,args); return exp;
  }
  function load(src, done){
    var s=document.createElement("script"); s.src=src; s.onload=done; s.onerror=done; document.head.appendChild(s);
  }
  function format(value, unit, locale){
    if(typeof value==="string") return value;
    if(value==null) return "—";
    if(unit==="currency") return new Intl.NumberFormat(locale==="he"?"he-IL":"en-US",{style:"currency",currency:"ILS",maximumFractionDigits:0}).format(value);
    if(unit==="percent") return new Intl.NumberFormat(locale).format(value)+"%";
    if(unit==="months") return new Intl.NumberFormat(locale).format(value)+" "+(locale==="he"?"חודשים":"months");
    if(unit==="years") return new Intl.NumberFormat(locale).format(value)+" "+(locale==="he"?"שנים":"years");
    return new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(value);
  }
  function label(def,key,locale){var e=def.labels[key];return e?(locale==="he"?e.he:e.en):key;}
  function render(def, out, locale){
    var box=document.getElementById("calc-result"); if(!box) return;
    var rows=out.rows.map(function(row){return '<div class="calc-row"><dt>'+label(def,row.key,locale)+'</dt><dd>'+format(row.value,row.unit,locale)+'</dd></div>';}).join("");
    box.innerHTML='<p class="calc-primary"><span>'+label(def,out.primary.key,locale)+'</span><strong>'+format(out.primary.value,out.primary.unit,locale)+'</strong></p><dl class="calc-rows">'+rows+'</dl>';
  }
  function run(){
    var form=document.querySelector("[data-calculator]"); if(!form) return;
    var locale=form.getAttribute("data-locale")==="he"?"he":"en";
    var def=req("lib/calculators/public").getCalculator(form.getAttribute("data-calculator"));
    if(!def) return;
    function inputs(){var out={}; for(var i=0;i<def.fields.length;i++){var f=def.fields[i]; var el=form.querySelector("[name='"+f.id+"']"); var v=el?Number(el.value):f.defaultValue; out[f.id]=Number.isFinite(v)?v:f.defaultValue;} return out;}
    function update(){render(def,def.compute(inputs()),locale);}
    form.addEventListener("input",update);
    var reset=document.querySelector("[data-calc-reset]");
    if(reset) reset.addEventListener("click",function(){for(var i=0;i<def.fields.length;i++){var f=def.fields[i]; var el=form.querySelector("[name='"+f.id+"']"); if(el) el.value=String(f.defaultValue);} update();});
    update();
  }
  load(document.currentScript.src.replace(/calc\\.js.*$/,"core.js"), function(){
    try{run();}catch(e){if(window.console) console.warn("calculator unavailable",e);}
  });
})();`;

function main() {
  compile();
  const core = loadCore();
  const calculators = core.listCalculators();
  fs.mkdirSync(path.join(ROOT, "website", "calculators"), { recursive: true });
  fs.mkdirSync(path.join(ROOT, "website", "en", "calculators"), { recursive: true });
  for (const calculator of calculators) {
    const defaults = Object.fromEntries(
      calculator.fields.map((field) => [field.id, field.defaultValue]),
    );
    const output = core.computeCalculator(calculator.slug, defaults);
    calculator.primaryKey = output?.primary.key ?? calculator.slug;
    calculator.defaultOutput = output;
  }
  for (const calculator of calculators) {
    for (const locale of ["he", "en"]) {
      const file = path.join(
        ROOT,
        "website",
        ...(locale === "en" ? ["en"] : []),
        "calculators",
        `${calculator.slug}.html`,
      );
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, pageHtml(calculator, locale));
    }
  }
  fs.mkdirSync(CORE_DIR, { recursive: true });
  fs.writeFileSync(CONTROLLER_FILE, CONTROLLER);

  const sitemapFile = path.join(ROOT, "website", "sitemap.xml");
  if (fs.existsSync(sitemapFile)) {
    let sitemap = fs.readFileSync(sitemapFile, "utf8");
    const entries = [];
    for (const calculator of calculators) {
      for (const locale of ["he", "en"]) {
        const loc = `${SITE}/${locale === "en" ? "en/" : ""}calculators/${calculator.slug}.html`;
        if (sitemap.includes(`<loc>${loc}</loc>`)) continue;
        entries.push(`  <url>
    <loc>${loc}</loc>
    <lastmod>${calculator.asOf}</lastmod>
    <xhtml:link rel="alternate" hreflang="he" href="${SITE}/calculators/${calculator.slug}.html"/>
    <xhtml:link rel="alternate" hreflang="en" href="${SITE}/en/calculators/${calculator.slug}.html"/>
  </url>`);
      }
    }
    if (entries.length) {
      sitemap = sitemap.replace("</urlset>", `${entries.join("\n")}\n</urlset>`);
      fs.writeFileSync(sitemapFile, sitemap);
    }
  }

  console.log(
    `build-calculators: ${calculators.length} calculators, ${calculators.length * 2} pages, core ${Math.round(fs.statSync(CORE_FILE).size / 1024)} KB`,
  );
}

main();
