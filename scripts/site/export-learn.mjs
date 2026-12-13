// Keep the website learning articles in sync with the app's source of truth, src/content/learn.ts.
// Run: node scripts/site/export-learn.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const source = fs.readFileSync(path.join(root, "src/content/learn.ts"), "utf8");
const marker = "export const ARTICLES: Article[] = [";
const start = source.indexOf(marker);
if (start < 0) throw new Error("learn.ts: ARTICLES not found");
const open = source.indexOf("[", start);
const end = source.lastIndexOf("];");
const articles = Function("return " + source.slice(open, end + 1))();
fs.writeFileSync(
  path.join(root, "scripts/site/content/learn-articles.json"),
  JSON.stringify(articles, null, 2) + "\n",
  "utf8",
);
console.log(`exported ${articles.length} learning articles`);
