import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const sourcePath = path.join("src", "app", "tokens.css");
const targetPath = path.join("website", "tokens.css");
const header =
  "/* Generated from src/app/tokens.css by npm run sync:tokens. Do not edit by hand. */\n";
// Compare and write LF regardless of the checkout's line-ending policy; otherwise Windows
// CRLF makes the committed copy look one byte out of date.
const source = fs.readFileSync(sourcePath, "utf8").replace(/\r\n/g, "\n");
const generated = header + source;

if (process.argv.includes("--check")) {
  const current = fs.existsSync(targetPath)
    ? fs.readFileSync(targetPath, "utf8").replace(/\r\n/g, "\n")
    : "";
  if (current !== generated) {
    console.error(
      `tokens.css is out of date. Run "npm run sync:tokens" and commit the result.\n` +
        `Expected ${generated.length} bytes, found ${current.length}.`,
    );
    process.exit(1);
  }
  console.log("tokens.css is in sync");
} else {
  fs.writeFileSync(targetPath, generated);
  console.log(`wrote ${targetPath}`);
}
