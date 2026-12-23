import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE_FILE = path.join(ROOT, "scripts/i18n/fr-server-translations.json");
const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) : {};
const args = process.argv.slice(2);
const FETCH = args.includes("--fetch");
const files = args.filter((a) => !a.startsWith("--"));
const DEFAULT_FILES = [
  "src/server/bot/ask.ts",
  "src/server/bot/business.ts",
  "src/server/bot/commands.ts",
  "src/server/bot/digest.ts",
  "src/server/bot/inbox.ts",
  "src/server/bot/index.ts",
  "src/server/bot/today.ts",
];
const targetFiles = (files.length ? files : DEFAULT_FILES).filter((f) =>
  fs.existsSync(path.join(ROOT, f)),
);

function isStrLike(node) {
  return (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateExpression(node)
  );
}
function templateParts(node) {
  if (ts.isStringLiteral(node)) return { text: node.text };
  if (ts.isNoSubstitutionTemplateLiteral(node)) return { text: node.text };
  let combined = node.head.text;
  node.templateSpans.forEach((span, index) => {
    combined += `[[[E${index}]]]${span.literal.text}`;
  });
  return {
    text: combined,
    expressions: node.templateSpans.map((span) => span.expression.getText()),
  };
}
function encodeNode(node, translated) {
  if (ts.isStringLiteral(node)) return JSON.stringify(translated);
  if (ts.isNoSubstitutionTemplateLiteral(node)) {
    if (!translated.includes("`") && !translated.includes("${") && !translated.includes("\\"))
      return `\`${translated}\``;
    return JSON.stringify(translated);
  }
  const chunks = translated.split(/\[\[\[E\d+\]\]\]/);
  const expressions = node.templateSpans.map((span) => span.expression.getText());
  if (chunks.length !== expressions.length + 1) return node.getText();
  let out = "`";
  chunks.forEach((chunk, index) => {
    out += chunk.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
    if (index < expressions.length) out += `\${${expressions[index]}}`;
  });
  out += "`";
  return out;
}
async function fetchBatch(texts) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const useAlt = attempt % 2 === 0;
    try {
      const url = useAlt
        ? `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=fr&q=${encodeURIComponent(texts.join("\n@@@PENNYSEG@@@\n"))}`
        : "https://translate.googleapis.com/translate_a/single?client=at&sl=en&tl=fr&dt=t";
      const res = useAlt
        ? await fetch(url)
        : await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ q: texts.join("\n@@@PENNYSEG@@@\n") }),
          });
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
        continue;
      }
      const json = await res.json();
      const text = useAlt
        ? Array.isArray(json)
          ? json.join("")
          : ""
        : (json?.[0] ?? []).map((part) => part?.[0] ?? "").join("");
      const parts = text.split("@@@PENNYSEG@@@");
      if (parts.length === texts.length) return parts.map((p) => p.trim());
      if (texts.length === 1) continue;
      const mid = Math.ceil(texts.length / 2);
      return [...(await fetchBatch(texts.slice(0, mid))), ...(await fetchBatch(texts.slice(mid)))];
    } catch (error) {
      if (attempt === 9) throw error;
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
  }
  throw new Error("translate failed");
}

const plans = [];
for (const file of targetFiles) {
  const source = fs.readFileSync(path.join(ROOT, file), "utf8");
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const insertions = [];
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "txt" &&
      node.arguments.length === 3 &&
      isStrLike(node.arguments[2])
    ) {
      const parts = templateParts(node.arguments[2]);
      insertions.push({ node, start: node.arguments[2].getEnd(), parts });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  plans.push({ file, source, insertions });
}
const missing = [
  ...new Set(
    plans.flatMap((plan) =>
      plan.insertions
        .map((item) => item.parts.text)
        .filter((text) => /[A-Za-z]{2}/.test(text) && !(text in cache)),
    ),
  ),
];
if (missing.length && !FETCH)
  throw new Error(`${missing.length} missing txt segment(s); run with --fetch`);
for (let i = 0; i < missing.length; i += 8) {
  const batch = missing.slice(i, i + 8);
  const out = await fetchBatch(batch);
  batch.forEach((key, j) => (cache[key] = out[j]));
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0) + "\n");
  await new Promise((r) => setTimeout(r, 250));
}
let changed = 0;
for (const plan of plans) {
  let source = plan.source;
  const sorted = [...plan.insertions].sort((a, b) => b.start - a.start);
  for (const item of sorted) {
    const translated = cache[item.parts.text];
    if (!translated) continue;
    const fr = encodeNode(item.node.arguments[2], translated);
    source = source.slice(0, item.start) + `, ${fr}` + source.slice(item.start);
    changed++;
  }
  if (source !== plan.source) fs.writeFileSync(path.join(ROOT, plan.file), source);
}
console.log(`txt French args: ${changed}`);

const formatFile = path.join(ROOT, "src/server/bot/format.ts");
let format = fs.readFileSync(formatFile, "utf8");
if (!format.includes("fr?: string): string =>")) {
  format = format.replace(
    /export const txt = \(locale: BotLocale, he: string, en: string\): string =>\s*\n\s*locale === "he" \? he : en;/,
    'export const txt = (locale: BotLocale, he: string, en: string, fr?: string): string =>\n  locale === "he" ? he : locale === "fr" && fr ? fr : en;',
  );
  fs.writeFileSync(formatFile, format);
}
