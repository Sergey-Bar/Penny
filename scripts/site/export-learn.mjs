// Keep the website learning articles in sync with the app's source of truth, src/content/learn.ts.
// Run: node scripts/site/export-learn.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
function readArray(rel, marker) {
  const source = fs.readFileSync(path.join(root, rel), "utf8");
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`${rel}: ${marker} not found`);
  const open = source.indexOf("[", start);
  const end = source.indexOf("];", open);
  const literal = source.slice(open, end + 1).replace(/\.\.\.EXTRA_ARTICLES,?/g, "");
  return Function("return " + literal)();
}
const main = readArray("src/content/learn.ts", "export const ARTICLES: Article[] = [");
const extra = readArray("src/content/learn-5.ts", "export const EXTRA_ARTICLES: Article[] = [");
const articles = [...main.filter(Boolean), ...extra];
fs.writeFileSync(
  path.join(root, "scripts/site/content/learn-articles.json"),
  JSON.stringify(articles, null, 2) + "\n",
  "utf8",
);
console.log(`exported ${articles.length} learning articles`);
