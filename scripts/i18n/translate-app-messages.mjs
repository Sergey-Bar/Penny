// Translates src/i18n/messages/en.json into a full target locale (default fr) with ICU plural/select
// syntax, placeholders, HTML tags, newlines and URLs protected. The translation memory lives in
// scripts/i18n/<locale>-app-translations.json; a missing segment fails the build (no English fallback).
//
//   node scripts/i18n/translate-app-messages.mjs fr --fetch
//   node scripts/i18n/translate-app-messages.mjs fr            # cache-only, used by gates/build
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "../..");
const args = process.argv.slice(2);
const LOCALE = args.find((arg) => /^[a-z]{2}$/.test(arg)) ?? "fr";
const FETCH = args.includes("--fetch");
const CACHE_FILE = path.join(HERE, `${LOCALE}-app-translations.json`);
const MARK = "@@@PENNYSEG@@@";
const BATCH = 24;

if (LOCALE === "en") throw new Error("en is the source locale");
const rawCache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) : {};
const cache = Object.fromEntries(
  Object.entries(rawCache).map(([k, v]) => [k.replace(/\r\n?/g, "\n"), v]),
);

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function matchingBrace(text, open) {
  let depth = 0;
  let quote = null;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" && text[i + 1] === "'") {
      i++;
      continue;
    }
    if (ch === "'" && /[{},#\s]/.test(text[i + 1] ?? "")) {
      quote = "'";
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Splits an ICU plural/select body into `selector {body}` branches. */
function parseBranches(body) {
  const branches = [];
  let index = 0;
  while (index < body.length) {
    while (index < body.length && /\s/.test(body[index])) index++;
    if (index >= body.length) break;
    const selectorMatch =
      /^(=\d+|\d+|zero|one|two|few|many|other|offset:\d+|[A-Za-z0-9_-]+)\s*\{/.exec(
        body.slice(index),
      );
    if (!selectorMatch) return null;
    const selector = selectorMatch[1];
    const open = index + selectorMatch[0].length - 1;
    const close = matchingBrace(body, open);
    if (close < 0) return null;
    branches.push({ selector, body: body.slice(open + 1, close) });
    index = close + 1;
  }
  return branches;
}

/**
 * Converts a message into a template with markers:
 *   [[[A0]]] raw placeholder / tag / URL / newline
 *   [[[I0]]] nested ICU plural/select block (its branch bodies are templates themselves)
 */
function buildTemplate(input, { inPlural = false } = {}) {
  const refs = [];
  const marker = (ref) => `[[[${refs.push(ref) - 1}]]]`;
  let out = "";
  let index = 0;
  while (index < input.length) {
    const ch = input[index];
    if (ch === "\n") {
      out += marker({ type: "raw", raw: "\n" });
      index++;
      continue;
    }
    if (ch === "{") {
      const close = matchingBrace(input, index);
      if (close < 0) {
        out += ch;
        index++;
        continue;
      }
      const inner = input.slice(index + 1, close);
      const plural = /^\s*([A-Za-z0-9_]+)\s*,\s*(plural|select|selectordinal)\s*,([\s\S]*)$/.exec(
        inner,
      );
      if (plural) {
        const branches = parseBranches(plural[3]);
        if (branches) {
          const nested = branches.map((branch) => ({
            selector: branch.selector,
            template: buildTemplate(branch.body, { inPlural: true }),
          }));
          out += marker({
            type: "icu",
            variable: plural[1].trim(),
            kind: plural[2],
            branches: nested,
          });
          index = close + 1;
          continue;
        }
      }
      out += marker({ type: "raw", raw: input.slice(index, close + 1) });
      index = close + 1;
      continue;
    }
    if (ch === "<") {
      const tag = /^<\/?[A-Za-z][^>]*>/.exec(input.slice(index));
      if (tag) {
        out += marker({ type: "raw", raw: tag[0] });
        index += tag[0].length;
        continue;
      }
    }
    if (ch === "&") {
      const entity = /^&(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);/.exec(input.slice(index));
      if (entity) {
        out += marker({ type: "raw", raw: entity[0] });
        index += entity[0].length;
        continue;
      }
    }
    if (input.startsWith("http://", index) || input.startsWith("https://", index)) {
      const url = /^https?:\/\/[^\s"'<>]+/.exec(input.slice(index));
      if (url) {
        out += marker({ type: "raw", raw: url[0] });
        index += url[0].length;
        continue;
      }
    }
    if (ch === "#" && inPlural) {
      out += marker({ type: "raw", raw: "#" });
      index++;
      continue;
    }
    out += ch;
    index++;
  }
  return { template: out, refs };
}

function collectTemplates(root) {
  const list = [];
  const visit = (node, id) => {
    list.push({ id, node });
    for (const ref of node.refs) {
      if (ref.type === "icu") {
        for (const branch of ref.branches) visit(branch.template, `${id}/${branch.selector}`);
      }
    }
  };
  visit(root, "0");
  return list;
}

function leafEntries(root) {
  const entries = [];
  const walk = (value, pathParts) => {
    if (typeof value === "string") entries.push({ path: pathParts, value });
    else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) walk(child, [...pathParts, key]);
    }
  };
  walk(root, []);
  return entries;
}

function setPath(root, pathParts, value) {
  let target = root;
  for (const part of pathParts.slice(0, -1)) {
    if (!target[part] || typeof target[part] !== "object") target[part] = {};
    target = target[part];
  }
  target[pathParts[pathParts.length - 1]] = value;
}

async function fetchBatch(texts) {
  // Send trimmed cores so the delimiter has no ambiguous newlines; the caller keeps the original
  // leading/trailing whitespace of each template.
  const cores = texts.map((text) => text.trim());
  const q = cores.join(MARK);
  const urls = [
    "https://translate.googleapis.com/translate_a/single?client=at&sl=en&dt=t",
    "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en",
  ];
  for (let attempt = 0; attempt < 10; attempt++) {
    const useAlt = attempt % 2 === 1;
    const url = `${urls[useAlt ? 1 : 0]}&tl=${LOCALE}`;
    let res;
    try {
      res = useAlt
        ? await fetch(`${url}&q=${encodeURIComponent(q)}`)
        : await fetch(url, {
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
      await new Promise((r) => setTimeout(r, Math.min(30_000, 4000 * (attempt + 1))));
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
    const parts = text.split("@@@PENNYSEG@@@");
    if (parts.length === texts.length) {
      return parts.map((part) => part.trim());
    }
    if (texts.length === 1) {
      if (attempt === 9) throw new Error("translate: delimiter lost on a single segment");
      continue;
    }
    const mid = Math.ceil(texts.length / 2);
    return [...(await fetchBatch(texts.slice(0, mid))), ...(await fetchBatch(texts.slice(mid)))];
  }
  throw new Error("translate: rate-limited after retries");
}

function markerPattern(template) {
  const matches = [...template.matchAll(/\[\[\[(\d+)\]\]\]/g)];
  return matches.map((m) => Number(m[1]));
}

function restoreTemplate(node, cacheMap, onMissing) {
  const source = cacheMap[node.template] ?? node.template;
  let text = source;
  // Replace markers with recursive output. Use a function so $ signs in translations stay literal.
  const used = new Set();
  text = text.replace(/\[\[\[(\d+)\]\]\]/g, (_m, rawId) => {
    const id = Number(rawId);
    used.add(id);
    const ref = node.refs[id];
    if (!ref) return "";
    if (ref.type === "raw") return ref.raw;
    const branches = ref.branches
      .map(
        (branch) => `${branch.selector} {${restoreTemplate(branch.template, cacheMap, onMissing)}}`,
      )
      .join(" ");
    return `{${ref.variable}, ${ref.kind}, ${branches}}`;
  });
  for (let id = 0; id < node.refs.length; id++) {
    if (!used.has(id)) onMissing?.(id);
  }
  return text;
}

async function main() {
  const en = JSON.parse(fs.readFileSync(path.join(ROOT, "src/i18n/messages/en.json"), "utf8"));
  const entries = leafEntries(en);
  const transformed = entries.map((entry) => {
    const root = buildTemplate(entry.value);
    const nodes = collectTemplates(root);
    return { ...entry, root, nodes };
  });
  const templates = new Map();
  for (const entry of transformed) {
    for (const node of entry.nodes) {
      const key = node.node.template;
      if (!templates.has(key)) templates.set(key, node.node);
    }
  }
  const missing = [...templates.keys()].filter(
    (key) => /[A-Za-z]/.test(key.replace(/\[\[\[\d+\]\]\]/g, "")) && !(key in cache),
  );
  if (args.includes("--dry")) {
    console.log(
      `translate-app-messages: ${entries.length} strings, ${templates.size} templates, ${missing.length} missing`,
    );
    return;
  }
  if (missing.length && !FETCH) {
    throw new Error(
      `translate-app-messages: ${missing.length} segment(s) missing from ${path.basename(CACHE_FILE)}; run with --fetch`,
    );
  }
  if (FETCH && missing.length) {
    console.log(`translate-app-messages: translating ${missing.length} segments to ${LOCALE}`);
    const batchSize = Number(process.env.PENNY_TRANSLATE_BATCH || BATCH);
    for (let i = 0; i < missing.length; i += batchSize) {
      const batch = missing.slice(i, i + batchSize);
      const output = await fetchBatch(batch);
      batch.forEach((key, j) => {
        const lead = /^\s*/.exec(key)?.[0] ?? "";
        const trail = /\s*$/.exec(key)?.[0] ?? "";
        cache[key] = `${lead}${output[j]}${trail}`;
      });
      fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0) + "\n");
      if (i % (batchSize * 10) === 0) {
        console.log(
          `translate-app-messages: ${Math.min(i + batchSize, missing.length)}/${missing.length}`,
        );
      }
      await new Promise((r) => setTimeout(r, 25));
    }
  }
  const out = {};
  const problems = [];
  for (const entry of transformed) {
    let missingMarker = false;
    const translated = restoreTemplate(entry.root, cache, (id) => {
      missingMarker = true;
      problems.push(`${entry.path.join(".")} lost marker ${id}`);
    });
    // Keep a value identical to the source only when it has no letters (numbers, symbols, codes).
    if (!/[A-Za-z]/.test(entry.value.replace(/\[\[\[\d+\]\]\]/g, "")) || missingMarker) {
      setPath(out, entry.path, entry.value);
      continue;
    }
    if (!translated.trim()) {
      problems.push(`${entry.path.join(".")} translated to an empty string`);
      setPath(out, entry.path, entry.value);
      continue;
    }
    setPath(out, entry.path, translated);
  }
  if (problems.length) {
    for (const problem of problems.slice(0, 20))
      console.error(`translate-app-messages: ${problem}`);
    throw new Error(`translate-app-messages: ${problems.length} marker/value problem(s)`);
  }
  fs.writeFileSync(
    path.join(ROOT, `src/i18n/messages/${LOCALE}.json`),
    JSON.stringify(out, null, 2) + "\n",
  );
  console.log(
    `translate-app-messages: wrote ${LOCALE}.json (${entries.length} strings, ${templates.size} templates, ${Object.keys(cache).length} cached).`,
  );
}

function flywheel() {}
await main();
