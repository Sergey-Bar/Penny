// Codemod: adds a French branch to `locale === "he" ? <he> : <en>` / `he ? <he> : <en>`
// string/template ternaries in server-generated copy. Translations live in
// scripts/i18n/fr-server-translations.json; missing strings fail unless --fetch is passed.
//   node scripts/i18n/add-french-server-branches.mjs --fetch [files...]
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE_FILE = path.join(ROOT, "scripts/i18n/fr-server-translations.json");
const args = process.argv.slice(2);
const FETCH = args.includes("--fetch");
const files = args.filter((a) => !a.startsWith("--"));
const DEFAULT_FILES = [
  "src/server/pip/answers.ts",
  "src/server/pip/briefing.ts",
  "src/server/pip/calculators.ts",
  "src/server/pip/tools.ts",
  "src/server/pip/planner.ts",
  "src/server/pip/agent.ts",
  "src/server/bot/format.ts",
  "src/server/bot/today.ts",
  "src/server/bot/inbox.ts",
  "src/server/bot/digest.ts",
  "src/server/bot/prompts.ts",
  "src/lib/person-loans.ts",
  "src/lib/ask.ts",
];
const targetFiles = (files.length ? files : DEFAULT_FILES).filter((f) =>
  fs.existsSync(path.join(ROOT, f)),
);

const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) : {};
const MARK = "\n@@@PENNYSEG@@@\n";

function isStrLike(node) {
  return (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateExpression(node)
  );
}

function templateParts(node) {
  const text = node.getText();
  if (ts.isStringLiteral(node)) return { kind: "string", text: node.text };
  if (ts.isNoSubstitutionTemplateLiteral(node)) return { kind: "template", text: node.text };
  const pieces = [];
  let code = "";
  pieces.push(node.head.text);
  for (const span of node.templateSpans) {
    code += `[[[E${pieces.length - 1}]]]`;
    pieces.push(span.literal.text);
    code += span.expression.getText();
  }
  // We need a marker for each expression separately. Rebuild as head + marker + literal...
  let combined = node.head.text;
  node.templateSpans.forEach((span, index) => {
    combined += `[[[E${index}]]]${span.literal.text}`;
  });
  return {
    kind: "templateExpr",
    text: combined,
    expressions: node.templateSpans.map((span) => span.expression.getText()),
  };
}

function encodeNode(node, translated) {
  if (ts.isStringLiteral(node)) {
    return JSON.stringify(translated);
  }
  if (ts.isNoSubstitutionTemplateLiteral(node)) {
    if (!translated.includes("`") && !translated.includes("${") && !translated.includes("\\"))
      return `\`${translated}\``;
    return JSON.stringify(translated);
  }
  // Template expression: restore expressions after translating the static text.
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

function collectReplacements(source, file) {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const replacements = [];
  const visit = (node) => {
    if (ts.isConditionalExpression(node)) {
      const conditionText = node.condition.getText(sf);
      let frCondition = null;
      const eqMatch = /^(.+?)\s*===\s*"he"$/.exec(conditionText.trim());
      if (eqMatch) frCondition = `${eqMatch[1].trim()} === "fr"`;
      else if (/^he$/.test(conditionText.trim()) && /\blocale\b/.test(source))
        frCondition = 'locale === "fr"';
      if (
        frCondition &&
        isStrLike(node.whenFalse) &&
        !/=== "fr"/.test(node.whenFalse.getText(sf).slice(0, 40))
      ) {
        const original = node.getText(sf);
        if (!original.includes('"fr"')) {
          replacements.push({
            node,
            frCondition,
            falseNode: node.whenFalse,
            start: node.getStart(sf),
            end: node.getEnd(),
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return replacements;
}

async function fetchBatch(texts) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const useAlt = attempt % 2 === 0;
    try {
      const url = useAlt
        ? `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=fr&q=${encodeURIComponent(texts.join(MARK))}`
        : "https://translate.googleapis.com/translate_a/single?client=at&sl=en&tl=fr&dt=t";
      const res = useAlt
        ? await fetch(url)
        : await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ q: texts.join(MARK) }),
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
  const replacements = collectReplacements(source, file);
  // Skip nested duplicates (outer conditional with false branch conditional are not string-like).
  plans.push({ file, source, replacements });
  for (const item of replacements) {
    const parts = templateParts(item.falseNode);
    item.parts = parts;
    if (/[A-Za-z]{2}/.test(parts.text) && !(parts.text in cache)) {
      item.missing = true;
    }
  }
}
const missing = [
  ...new Set(
    plans.flatMap((plan) => plan.replacements.filter((r) => r.missing).map((r) => r.parts.text)),
  ),
];
if (missing.length && !FETCH) {
  throw new Error(`french server branches: ${missing.length} missing segment(s); run with --fetch`);
}
for (let i = 0; i < missing.length; i += 8) {
  const batch = missing.slice(i, i + 8);
  const out = await fetchBatch(batch);
  batch.forEach((key, j) => (cache[key] = out[j]));
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0) + "\n");
  await new Promise((r) => setTimeout(r, 250));
}
let changedFiles = 0;
let branches = 0;
for (const plan of plans) {
  if (!plan.replacements.length) continue;
  let source = plan.source;
  const sorted = [...plan.replacements].sort((a, b) => b.start - a.start);
  for (const item of sorted) {
    const original = item.node.getText();
    const falseText = item.falseNode.getText();
    const translated = cache[item.parts.text] ?? null;
    if (!translated) continue;
    const frText = encodeNode(item.falseNode, translated);
    if (!frText || frText === falseText) continue;
    const condition = item.node.condition.getText();
    const trueText = item.node.whenTrue.getText();
    const replacement = `(${condition} ? ${trueText} : ${item.frCondition} ? ${frText} : ${falseText})`;
    source = source.slice(0, item.start) + replacement + source.slice(item.end);
    branches++;
  }
  if (source !== plan.source) {
    fs.writeFileSync(path.join(ROOT, plan.file), source);
    changedFiles++;
  }
}
console.log(
  `french server branches: ${branches} in ${changedFiles} files (${missing.length} translated now)`,
);
