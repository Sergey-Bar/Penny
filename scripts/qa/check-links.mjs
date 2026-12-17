#!/usr/bin/env node
/**
 * Internal link gate for the static site.
 *
 * Walks every HTML file under website/ (except the demo app and assets), resolves every local
 * href/src against the file that contains it, and fails when the target file is missing or a
 * fragment points at an id that does not exist. Same-origin absolute URLs are mapped back to
 * website/ so canonicals and hreflang links are checked too.
 *
 * Run after `npm run site:build`:  npm run check:links
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SITE = path.join(ROOT, "website");
const ORIGIN = "https://sergey-bar.github.io/Penny/";
const SKIP_DIRS = new Set(["assets", "demo", "node_modules", ".git"]);

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : walk(full);
    return entry.name.endsWith(".html") ? [full] : [];
  });

const cache = new Map();
const read = (file) => {
  if (!cache.has(file)) cache.set(file, fs.readFileSync(file, "utf8"));
  return cache.get(file);
};
const isFile = (file) => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

const JS_TABS = new Set([
  "overview",
  "guides",
  "reference",
  "answers",
  "learn",
  "glossary",
  "search",
  "quick",
]);
const anchors = (html) => ({
  ids: [...html.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]),
  calc: [...html.matchAll(/\sdata-calc-panel=["']([^"']+)["']/g)].map((m) => m[1]),
});
const isDocs = (file) => path.basename(file) === "docs.html";

/** Resolve a local URL from `fromFile` to an absolute path under website/, or null for external. */
function resolveUrl(raw, fromFile) {
  let url = raw.trim();
  if (!url || url === "#" || url.startsWith("?") || url.startsWith("#")) {
    if (url.startsWith("#") && url.length > 1) {
      const hash = decodeURIComponent(url.slice(1));
      return { samePageHash: hash, fromFile, ...anchors(read(fromFile)), docs: isDocs(fromFile) };
    }
    return null;
  }
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url) && !url.startsWith(ORIGIN)) return null;
  let absolute = false;
  if (url.startsWith(ORIGIN)) {
    url = url.slice(ORIGIN.length);
    absolute = true;
  }
  if (url.startsWith("/")) {
    url = url.slice(1);
    absolute = true;
  }

  const [beforeHash, rawHash = ""] = url.split("#");
  const [clean] = beforeHash.split("?");
  let target = absolute ? path.join(SITE, clean) : path.resolve(path.dirname(fromFile), clean);
  if (!target.startsWith(SITE)) return { outside: raw };
  if (clean === "" || clean.endsWith("/")) target = path.join(target, "index.html");
  return { target, hash: rawHash ? decodeURIComponent(rawHash) : "" };
}

const problems = [];
const files = walk(SITE);
const attr = /(?:\shref|\ssrc)="([^"]+)"/gi;
for (const file of files) {
  const html = read(file);
  const rel = path.relative(SITE, file).replaceAll("\\", "/");
  for (const match of html.matchAll(attr)) {
    const raw = match[1];
    const resolved = resolveUrl(raw, file);
    if (!resolved) continue;
    if (resolved.outside) {
      problems.push(`${rel}: local link escapes the site: ${raw}`);
      continue;
    }
    if (resolved.samePageHash) {
      const known =
        resolved.ids.includes(resolved.samePageHash) ||
        resolved.calc.includes(resolved.samePageHash) ||
        (resolved.docs && JS_TABS.has(resolved.samePageHash));
      if (resolved.samePageHash !== "top" && !known)
        problems.push(`${rel}: missing #${resolved.samePageHash}`);
      continue;
    }
    if (!isFile(resolved.target)) {
      problems.push(
        `${rel}: missing ${raw} -> ${path.relative(SITE, resolved.target).replaceAll("\\", "/")}`,
      );
      continue;
    }
    if (resolved.hash && resolved.target.endsWith(".html")) {
      if (resolved.hash === "top") continue;
      const target = anchors(read(resolved.target));
      const known =
        target.ids.includes(resolved.hash) ||
        target.calc.includes(resolved.hash) ||
        (isDocs(resolved.target) && JS_TABS.has(resolved.hash));
      if (!known)
        problems.push(
          `${rel}: ${raw} has no #${resolved.hash} in ${path.relative(SITE, resolved.target)}`,
        );
    }
  }
}

if (problems.length) {
  for (const problem of problems) console.error(`check:links: ${problem}`);
  console.error(
    `check:links: ${problems.length} broken internal link(s) across ${files.length} pages.`,
  );
  process.exit(1);
}
console.log(`check:links: ${files.length} pages, every local link and fragment resolves.`);
