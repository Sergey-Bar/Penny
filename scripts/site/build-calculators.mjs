#!/usr/bin/env node
/**
 * Build the canonical public calculator page for every calculator in
 * scripts/site/content/calculators.mjs:
 *
 *   website/calculators/<slug>.html
 *   website/en/calculators/<slug>.html
 *
 * The 15 calculators that also ship in the app use the shared app core compiled to
 * website/assets/calculators/core.js. The remaining site calculators use the same
 * website/assets/calc-core.js formulas as the calculators tab. The catalogue supplies
 * the title, question, fields and labels for every page, so the two never drift.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { installWriteRetry } from "../lib/fs-retry.mjs";
installWriteRetry();

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SITE_DIR = path.join(ROOT, "website");
const CONTENT = path.join(ROOT, "scripts", "site", "content");
const CORE_DIR = path.join(SITE_DIR, "assets", "calculators");
const CORE_FILE = path.join(CORE_DIR, "core.js");
const CONTROLLER_FILE = path.join(CORE_DIR, "calc.js");
const SITE = "https://sergey-bar.github.io/Penny";
const AS_OF = "2026-12-13";

const { CALCULATORS, FIELDS, RESULTS, GROUPS } = await import(
  pathToFileURL(path.join(CONTENT, "calculators.mjs")).href
);
const siteCore = await import(pathToFileURL(path.join(SITE_DIR, "assets", "calc-core.js")).href);

const docsModules = await Promise.all(
  fs
    .readdirSync(CONTENT)
    .filter((f) => /^docs-.*\.mjs$/.test(f))
    .sort((a, b) => a.localeCompare(b))
    .map((f) => import(pathToFileURL(path.join(CONTENT, f)).href)),
);
const docs = docsModules.flatMap((m) => m.PAGES ?? []);
const docBySlug = Object.fromEntries(docs.map((p) => [p.slug, p]));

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
  return requireModule("src/lib/calculators/public");
}

const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const plain = (html) =>
  [...String(html)]
    .reduce(
      (state, character) =>
        character === "<"
          ? { ...state, tag: true }
          : character === ">"
            ? { ...state, tag: false }
            : state.tag
              ? state
              : { ...state, out: state.out + character },
      { out: "", tag: false },
    )
    .out.replace(/&amp;/g, "&")
    .trim();

const clip = (text, max = 165) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(": "));
  return end > 60 ? cut.slice(0, end).trimEnd() + "." : cut.slice(0, cut.lastIndexOf(" ")) + "…";
};

const money = (locale) =>
  new Intl.NumberFormat(locale === "he" ? "he-IL" : "en-US", {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 0,
  });

function format(value, unit, locale) {
  if (typeof value === "string") return value;
  if (value == null) return "—";
  const number = new Intl.NumberFormat(locale === "he" ? "he-IL" : "en-US", {
    maximumFractionDigits: 2,
  });
  if (unit === "currency") return money(locale).format(value);
  if (unit === "percent") return `${number.format(value)}%`;
  if (unit === "months") return `${number.format(value)} ${locale === "he" ? "חודשים" : "months"}`;
  if (unit === "years") return `${number.format(value)} ${locale === "he" ? "שנים" : "years"}`;
  return number.format(value);
}

const siteUnit = (key) => {
  if (key === "months") return "months";
  if (key === "years") return "years";
  if (["yield", "cashOnCash", "netPct"].includes(key)) return "percent";
  if (["covered", "breakEven"].includes(key)) return "number";
  return "currency";
};

const siteValue = (key, value, locale) => {
  if (key === "covered" || key === "breakEven") return (Number(value) || 0).toFixed(1);
  if (key === "months" || key === "years") {
    if (value == null) return locale === "he" ? "מעל 100 שנה" : "over 100 years";
    return locale === "he"
      ? `${Math.ceil(value)} ${key === "years" ? "שנים" : "חודשים"}`
      : `${Math.ceil(value)} ${key === "years" ? "years" : "months"}`;
  }
  return format(value, siteUnit(key), locale);
};

function normalise(appDef, c) {
  const appFields = appDef?.fields;
  const appLabels = appDef?.labels;
  const resultRows = RESULTS[c.id] ?? [];
  const labels = appLabels
    ? appLabels
    : Object.fromEntries(resultRows.map(([key, he, en]) => [key, { he, en }]));
  return {
    fields: appFields
      ? appFields.map((field) => ({
          id: field.id,
          label: field.label,
          default: field.defaultValue,
          step: field.step ?? 1,
          min: field.min,
          max: field.max,
          kind: field.kind,
        }))
      : (FIELDS[c.id] ?? []).map((field) => ({
          id: field.k,
          label: { he: field.he, en: field.en },
          default: field.v,
          step: field.step ?? 1,
          unit: field.unit ?? "",
          kind: "number",
        })),
    labels,
    resultKeys: appFields ? null : resultRows.map(([key]) => key),
  };
}

function outputFor(c, appDef, core, locale) {
  const defaults = Object.fromEntries(
    normalise(appDef, c).fields.map((field) => [field.id, field.default]),
  );
  if (appDef) {
    const output = core.computeCalculator(c.slug, defaults);
    return {
      primary: {
        key: output.primary.key,
        value: output.primary.value,
        unit: output.primary.unit,
      },
      rows: output.rows,
    };
  }
  const output = siteCore.compute(c.id, defaults, locale);
  return {
    primary: {
      key: output.primary,
      value: output.rows[output.primary],
      unit: siteUnit(output.primary),
    },
    rows: (RESULTS[c.id] ?? []).map(([key]) => ({
      key,
      value: output.rows[key],
      unit: siteUnit(key),
    })),
  };
}

function fieldsHtml(calc, locale, engine) {
  return calc.fields
    .map((field) => {
      const label = field.label[locale];
      const attrs = [
        `id="f-${esc(field.id)}"`,
        `name="${esc(field.id)}"`,
        `type="number"`,
        `value="${esc(field.default)}"`,
        `step="${esc(field.step ?? 1)}"`,
        `inputmode="decimal"`,
        engine === "site" ? "data-site-field" : "",
      ].filter(Boolean);
      if (field.min != null) attrs.push(`min="${esc(field.min)}"`);
      if (field.max != null) attrs.push(`max="${esc(field.max)}"`);
      return `<label class="calc-field" for="f-${esc(field.id)}"><span>${esc(label)}${field.kind === "percent" ? " (%)" : ""}</span><input ${attrs.join(" ")}>${field.unit ? `<small>${esc(field.unit)}</small>` : ""}</label>`;
    })
    .join("\n        ");
}

function resultHtml(calc, output, locale, engine) {
  const label = (key) => calc.labels[key]?.[locale] ?? key;
  const primary = output.primary;
  const primaryValue =
    calc.slug === "leaseBuy"
      ? money(locale).format(Math.abs(Number(primary.value) || 0))
      : engine === "site"
        ? siteValue(primary.key, primary.value, locale)
        : format(primary.value, primary.unit, locale);
  const rows = output.rows
    .filter((row) => row.key !== primary.key)
    .map(
      (row) =>
        `<div class="calc-row"><dt>${esc(label(row.key))}</dt><dd data-site-out="${esc(row.key)}">${
          engine === "site"
            ? esc(siteValue(row.key, row.value, locale))
            : esc(format(row.value, row.unit, locale))
        }</dd></div>`,
    )
    .join("\n          ");
  return `<p class="calc-primary"><span>${esc(label(primary.key))}</span><strong ${
    engine === "site" ? 'data-site-primary=""' : ""
  }>${esc(primaryValue)}</strong></p>
        <dl class="calc-rows">
          ${rows}
        </dl>`;
}

function pageHtml(c, locale, defined) {
  const he = locale === "he";
  const lang = he ? "he" : "en";
  const dir = he ? "rtl" : "ltr";
  const prefix = he ? ".." : "../.."; // assets live at the site root
  const pagePrefix = ".."; // pages live in the same language tree as this calculator
  const canonical = he
    ? `${SITE}/calculators/${c.slug}.html`
    : `${SITE}/en/calculators/${c.slug}.html`;
  const title = `${c[locale].title} — ${he ? "מחשבון" : "calculator"} · Penny`;
  const description = clip(`${c[locale].q} ${c[locale].what}`);
  const output = outputFor(c, defined.appDef, defined.core, locale);
  const engine = defined.appDef ? "app" : "site";
  const group = GROUPS.find((g) => g.id === c.group);
  const assumptions = defined.appDef
    ? defined.appDef.assumptions.map((item) => item[locale])
    : he
      ? [
          "החישוב הוא הערכה לפי הקלט שהזנתם, ואינו ייעוץ פיננסי, מס או פנסיוני.",
          "כל הנתונים נשארים בדפדפן; אין שליחה לשרת, אין חשבון ואין העלאת קבצים.",
          "באפליקציה אותו חישוב רץ על הנתונים האמיתיים שלכם, עם שמירה והיסטוריה.",
        ]
      : [
          "The result is an estimate from the inputs above, not financial, tax or pension advice.",
          "Everything stays in your browser: nothing is sent to a server and no file is uploaded.",
          "The app runs the same calculation on your real data, with saving and history.",
        ];
  const sources = defined.appDef
    ? defined.appDef.sources
        .map((source) =>
          source.url
            ? `<a href="${esc(source.url)}" rel="noreferrer">${esc(source.label)}</a>`
            : esc(source.label),
        )
        .join(" · ")
    : (c.docs ?? [])
        .map((slug) => {
          const doc = docBySlug[slug];
          return doc ? `<a href="${pagePrefix}/docs-${slug}.html">${esc(doc[locale].title)}</a>` : "";
        })
        .join(" · ");
  const asOf = defined.appDef?.asOf ?? AS_OF;
  const related = CALCULATORS.filter((x) => x.group === c.group && x.id !== c.id).slice(0, 4);
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: c[locale].title,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Any",
        url: canonical,
        inLanguage: lang,
        description,
        offers: { "@type": "Offer", price: "0", priceCurrency: "ILS" },
        isAccessibleForFree: true,
        isPartOf: { "@type": "WebSite", name: "Penny", url: `${SITE}/` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: he ? "מחשבונים" : "Calculators",
            item: `${SITE}/${he ? "" : "en/"}calculators.html`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: plain(group?.[locale].h ?? c[locale].title),
            item: `${SITE}/${he ? "" : "en/"}calculators.html`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: c[locale].title,
            item: canonical,
          },
        ],
      },
    ],
  };
  const controller =
    engine === "app"
      ? `<script src="${prefix}/assets/calculators/calc.js" defer></script>`
      : `<script type="module" src="${prefix}/assets/site-calculator-page.js" defer></script>`;

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<script src="${prefix}/lang.js?v=3"></script>
<link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" hreflang="he" href="${SITE}/calculators/${c.slug}.html">
<link rel="alternate" hreflang="en" href="${SITE}/en/calculators/${c.slug}.html">
<link rel="alternate" hreflang="x-default" href="${SITE}/calculators/${c.slug}.html">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:site_name" content="Penny">
<meta property="og:locale" content="${he ? "he_IL" : "en_US"}">
<meta property="og:locale:alternate" content="${he ? "en_US" : "he_IL"}">
<meta property="og:image" content="${SITE}/assets/og-${lang}.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${SITE}/assets/og-${lang}.png">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<link rel="stylesheet" href="${prefix}/assets/site-shell.css">
<style>
.calc-wrap{max-width:52rem;margin:0 auto;padding:2rem 1rem 4rem}
.calc-crumbs{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;font-size:.9rem;color:var(--muted,#555)}
.calc-crumbs a{color:inherit}
.calc-lead{font-size:1.15rem;line-height:1.6;color:var(--muted,#555);margin:.5rem 0 1.5rem}
.calc-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr));gap:1rem;margin:1.5rem 0}
.calc-field{display:flex;flex-direction:column;gap:.35rem;font-weight:600}
.calc-field small{font-weight:400;color:var(--muted,#555)}
.calc-field input{font:inherit;font-weight:400;padding:.65rem .75rem;border:1px solid var(--border,#c9c9d4);border-radius:.65rem;background:var(--surface,#fff);color:inherit}
.calc-result{border:1px solid var(--border,#c9c9d4);border-radius:1rem;padding:1rem 1.25rem;background:var(--surface,#fff)}
.calc-primary{display:flex;justify-content:space-between;gap:1rem;align-items:baseline;margin:0 0 .75rem;font-size:1.1rem}
.calc-primary strong{font-size:1.6rem}
.calc-row{display:flex;justify-content:space-between;gap:1rem;padding:.4rem 0;border-top:1px solid var(--border,#e4e4ec)}
.calc-row dt,.calc-row dd{margin:0}
.calc-note{color:var(--muted,#555);font-size:.95rem;line-height:1.6}
.calc-actions{display:flex;gap:.75rem;margin:1rem 0}
.calc-actions button{font:inherit;padding:.6rem 1.1rem;border-radius:999px;border:1px solid var(--border,#c9c9d4);background:transparent;color:inherit;cursor:pointer}
.calc-related{display:grid;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr));gap:.75rem;margin-top:1.5rem}
.calc-related a{display:block;padding:.85rem 1rem;border:1px solid var(--border,#e4e4ec);border-radius:.85rem;color:inherit;text-decoration:none}
.calc-related small{display:block;color:var(--muted,#555);margin-top:.25rem}
.calc-docs a{margin-inline-end:.75rem}
.calc-legal{margin-top:3rem;padding-top:1rem;border-top:1px solid var(--border,#e4e4ec);color:var(--muted,#555);font-size:.85rem;line-height:1.55}
.calc-legal nav{display:flex;flex-wrap:wrap;gap:.35rem 1rem;margin-bottom:.45rem}
.calc-legal a{color:inherit}
</style>
</head>
<body>
<a class="skip" href="#main">${he ? "דלג לתוכן" : "Skip to content"}</a>
<main id="main" class="calc-wrap">
  <nav class="calc-crumbs" aria-label="${he ? "מיקום באתר" : "Breadcrumb"}">
    <a href="${pagePrefix}/">Penny</a><span aria-hidden="true">/</span>
    <a href="${pagePrefix}/calculators.html">${he ? "מחשבונים" : "Calculators"}</a><span aria-hidden="true">/</span>
    <span aria-current="page">${esc(c[locale].title)}</span>
  </nav>
  <h1>${esc(c[locale].title)}</h1>
  <p class="calc-lead">${esc(c[locale].q)} ${esc(c[locale].what)}</p>
  <p class="calc-note">${he ? "מחשבון מקומי. שום נתון לא נשלח לשום מקום, אין צורך בחשבון ואין העלאת קבצים. הערכה בלבד, לא ייעוץ פיננסי." : "A local calculator. Nothing leaves this page, no account is needed and no file is uploaded. An estimate only, not financial advice."}</p>
  <form class="calc-form" ${engine === "app" ? `data-calculator="${esc(c.slug)}"` : `data-site-calculator="${esc(c.id)}"`} data-locale="${lang}">
        ${fieldsHtml(defined.calc, locale, engine)}
  </form>
  <div class="calc-actions"><button type="button" ${engine === "app" ? "data-calc-reset" : "data-site-reset"}>${he ? "ערכים לדוגמה" : "Example values"}</button></div>
  <div class="calc-result" id="calc-result" aria-live="polite">
    ${resultHtml(defined.calc, output, locale, engine)}
  </div>
  <h2>${he ? "הנחות" : "Assumptions"}</h2>
  <ul class="calc-note">
    ${assumptions.map((item) => `<li>${esc(item)}</li>`).join("\n    ")}
  </ul>
  <p class="calc-note">${he ? "מקורות ותאריך בדיקה" : "Sources and checked date"}: ${sources} · ${esc(asOf)}</p>
  ${
    defined.appDef
      ? `<p class="calc-docs">${(c.docs ?? [])
          .map((slug) => {
            const doc = docBySlug[slug];
            return doc ? `<a href="${pagePrefix}/docs-${slug}.html">${esc(doc[locale].title)}</a>` : "";
          })
          .join("")}</p>`
      : ""
  }
  <p><a class="btn btn-primary" href="${pagePrefix}/install.html">${he ? "להתקין את Penny" : "Install Penny"}</a></p>
  ${
    related.length
      ? `<aside class="calc-related" aria-label="${he ? "מחשבונים קשורים" : "Related calculators"}"><h2>${he ? "מחשבונים קשורים" : "Related calculators"}</h2>${related
          .map(
            (x) =>
              `<a href="./${x.slug}.html"><b>${esc(x[locale].title)}</b><small>${esc(x[locale].q)}</small></a>`,
          )
          .join("")}</aside>`
      : ""
  }
</main>
<footer class="calc-legal">
  <nav aria-label="${he ? "אמון ומשפט" : "Trust & Legal"}">
    <a href="${pagePrefix}/trust.html">${he ? "מרכז האמון" : "Trust center"}</a>
    <a href="${pagePrefix}/privacy.html">${he ? "פרטיות" : "Privacy"}</a>
    <a href="${pagePrefix}/terms.html">${he ? "תנאים" : "Terms"}</a>
    <a href="${pagePrefix}/security.html">${he ? "אבטחה" : "Security"}</a>
    <a href="${pagePrefix}/accessibility.html">${he ? "נגישות" : "Accessibility"}</a>
    <a href="${pagePrefix}/verify.html">${he ? "אימות הורדה" : "Verify a download"}</a>
  </nav>
  <p>${he ? "Penny היא תוכנה שאתם מריצים בעצמכם, לא שירות פיננסי מורשה. הערכות בלבד, לא ייעוץ." : "Penny is self-hosted software, not a licensed financial service. Estimates only, not advice."}</p>
</footer>
${controller}
</body>
</html>
`;
}

const SITE_CONTROLLER = `import { compute } from "./calc-core.js";

const form = document.querySelector("[data-site-calculator]");
if (form) {
  const id = form.dataset.siteCalculator;
  const locale = form.getAttribute("data-locale") === "he" ? "he" : "en";
  const result = document.getElementById("calc-result");
  const money = new Intl.NumberFormat(locale === "he" ? "he-IL" : "en-US", {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 0,
  });
  const number = new Intl.NumberFormat(locale === "he" ? "he-IL" : "en-US", {
    maximumFractionDigits: 2,
  });
  const unit = (key) => {
    if (key === "months") return "months";
    if (key === "years") return "years";
    if (["yield", "cashOnCash", "netPct"].includes(key)) return "percent";
    if (["covered", "breakEven"].includes(key)) return "number";
    return "currency";
  };
  const value = (key, input) => {
    if (typeof input === "string") return input;
    if (input == null) return "—";
    if (key === "covered" || key === "breakEven") return (Number(input) || 0).toFixed(1);
    if (key === "months" || key === "years") {
      if (input == null) return locale === "he" ? "מעל 100 שנה" : "over 100 years";
      return locale === "he"
        ? Math.ceil(input) + (key === "years" ? " שנים" : " חודשים")
        : Math.ceil(input) + (key === "years" ? " years" : " months");
    }
    if (unit(key) === "percent") return number.format(input) + "%";
    if (unit(key) === "currency") return money.format(input);
    return number.format(input);
  };
  const read = () =>
    Object.fromEntries(
      [...form.querySelectorAll("[data-site-field]")].map((input) => [
        input.name,
        Math.max(0, Number(input.value) || 0),
      ]),
    );
  const render = () => {
    const output = compute(id, read(), locale);
    const primary = output.rows[output.primary];
    const primaryEl = result?.querySelector("[data-site-primary]");
    if (primaryEl) {
      primaryEl.textContent =
        id === "leaseBuy" && primary != null
          ? money.format(Math.abs(primary))
          : value(output.primary, primary);
    }
    for (const out of result?.querySelectorAll("[data-site-out]") ?? [])
      out.textContent = value(out.dataset.siteOut, output.rows[out.dataset.siteOut]);
  };
  form.addEventListener("input", render);
  form.querySelector("[data-site-reset]")?.addEventListener("click", () => {
    for (const input of form.querySelectorAll("[data-site-field]"))
      input.value = input.defaultValue;
    render();
  });
  render();
}
`;

const APP_CONTROLLER = `(function(){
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
    var def=req("src/lib/calculators/public").getCalculator(form.getAttribute("data-calculator"));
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
  const appBySlug = new Map(core.listCalculators().map((entry) => [entry.slug, entry]));

  if (!appBySlug.size) throw new Error("app calculator core is empty");
  for (const c of CALCULATORS) {
    if (!c.slug) throw new Error(`calculator ${c.id} has no slug`);
    const duplicate = CALCULATORS.filter((x) => x.slug === c.slug).length;
    if (duplicate > 1) throw new Error(`duplicate calculator slug ${c.slug}`);
  }

  fs.mkdirSync(path.join(SITE_DIR, "calculators"), { recursive: true });
  fs.mkdirSync(path.join(SITE_DIR, "en", "calculators"), { recursive: true });

  for (const c of CALCULATORS) {
    const appDef = appBySlug.get(c.slug) ?? null;
    const defined = { c, appDef, core, calc: normalise(appDef, c) };
    for (const locale of ["he", "en"]) {
      const file = path.join(
        SITE_DIR,
        ...(locale === "en" ? ["en"] : []),
        "calculators",
        `${c.slug}.html`,
      );
      fs.writeFileSync(file, pageHtml(c, locale, defined));
    }
  }

  fs.mkdirSync(CORE_DIR, { recursive: true });
  fs.writeFileSync(path.join(SITE_DIR, "assets", "site-calculator-page.js"), SITE_CONTROLLER);
  fs.writeFileSync(CONTROLLER_FILE, APP_CONTROLLER);

  const sitemapFile = path.join(SITE_DIR, "sitemap.xml");
  let sitemap = fs.readFileSync(sitemapFile, "utf8");
  sitemap = sitemap.replace(
    /  <url>\r?\n    <loc>[^<]*(?:\/calculators\/|calculator-)[^<]*<\/loc>[\s\S]*?  <\/url>\r?\n/g,
    "",
  );
  const entries = [];
  for (const c of CALCULATORS) {
    const appDef = appBySlug.get(c.slug);
    const asOf = appDef?.asOf ?? AS_OF;
    for (const locale of ["he", "en"]) {
      const loc = `${SITE}/${locale === "en" ? "en/" : ""}calculators/${c.slug}.html`;
      entries.push(`  <url>
    <loc>${loc}</loc>
    <lastmod>${asOf}</lastmod>
    <xhtml:link rel="alternate" hreflang="he" href="${SITE}/calculators/${c.slug}.html"/>
    <xhtml:link rel="alternate" hreflang="en" href="${SITE}/en/calculators/${c.slug}.html"/>
  </url>`);
    }
  }
  sitemap = sitemap.replace("</urlset>", `${entries.join("\n")}\n</urlset>`);
  fs.writeFileSync(sitemapFile, sitemap);

  console.log(
    `build-calculators: ${CALCULATORS.length} calculators, ${CALCULATORS.length * 2} canonical pages, core ${Math.round(fs.statSync(CORE_FILE).size / 1024)} KB`,
  );
}

main();
