import { Window } from "happy-dom";

const norm = (s) => s.replace(/\s+/g, " ").trim();
const uniq = (a) => [...new Set(a)];
const BLOCK =
  /^(address|article|aside|blockquote|br|dd|details|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|td|th|tr|ul|dialog)$/i;

function parse(html) {
  const win = new Window();
  win.document.write(html);
  return win.document;
}

export function extractStructure(html) {
  const doc = parse(html);
  const all = [...doc.querySelectorAll("*")];
  const attr = (sel, name) =>
    uniq([...doc.querySelectorAll(sel)].map((e) => e.getAttribute(name)).filter(Boolean));
  return {
    headings: uniq(
      [...doc.querySelectorAll("h1,h2,h3,h4,[role=heading]")]
        .map((e) => norm(e.textContent))
        .filter(Boolean),
    ),
    hrefs: attr("[href]", "href"),
    ids: attr("[id]", "id"),
    dialogs: attr("dialog[id]", "id"),
    dataHooks: uniq(
      all.flatMap((e) =>
        [...e.attributes]
          .filter((a) => a.name.startsWith("data-"))
          .map((a) => (a.value ? `${a.name}=${a.value}` : a.name)),
      ),
    ),
  };
}

// Text with newlines at block boundaries; inline tags stay inside their sentence.
function visibleText(node) {
  let out = "";
  for (const c of node.childNodes) {
    if (c.nodeType === 3) out += c.textContent;
    else if (c.nodeType === 1) {
      const tag = c.tagName;
      if (/^(script|style|template)$/i.test(tag)) continue;
      const b = BLOCK.test(tag);
      out += (b ? "\n" : "") + visibleText(c) + (b ? "\n" : "");
    }
  }
  return out;
}

function rawTexts(html) {
  const doc = parse(html);
  const parts = [visibleText(doc.body)];
  for (const e of doc.querySelectorAll("[aria-label],[alt],[title]")) {
    if (e.closest("template")) continue;
    for (const n of ["aria-label", "alt", "title"]) {
      const v = e.getAttribute(n);
      if (v) parts.push(v);
    }
  }
  return parts;
}

export function extractSentences(html) {
  const out = rawTexts(html).flatMap((t) => t.split(/\.(?=\s|$)|[!?·|\n\r]+/).map(norm));
  return uniq(out.filter((s) => s.length >= 2));
}

export function diffParity(base, candidate) {
  const b = extractStructure(base);
  const c = extractStructure(candidate);
  const missing = [];
  for (const [list, kind] of [
    ["headings", "heading"],
    ["hrefs", "href"],
    ["ids", "id"],
    ["dialogs", "dialog"],
    ["dataHooks", "dataHook"],
  ]) {
    for (const v of b[list]) if (!c[list].includes(v)) missing.push({ kind, value: v });
  }
  // Joined by newline so a base sentence must sit inside one candidate fragment.
  const full = extractSentences(candidate).join("\n");
  for (const s of extractSentences(base))
    if (!full.includes(s)) missing.push({ kind: "sentence", value: s });
  return { missing };
}

export function applyAllowlist(missing, allow) {
  return missing.filter((m) => !allow.some((a) => a.kind === m.kind && a.value === m.value));
}
