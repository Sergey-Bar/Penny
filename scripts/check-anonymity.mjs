#!/usr/bin/env node
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const EXCLUDED_DIRS = new Set([
  ".git",
  ".next",
  ".std",
  "node_modules",
  "data",
  "coverage",
  "dist-desktop",
  "playwright-report",
  "test-results",
  "e2e-results",
]);
const TEXT = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".md",
  ".sql",
  ".yml",
  ".yaml",
  ".css",
  ".html",
  ".env",
  ".example",
  ".txt",
]);

// High-confidence credential shapes. These run even when no private term list is configured,
// so a fork or a local run still checks something instead of skipping the whole scan.
const BUILTIN_PATTERNS = [
  { name: "private key block", re: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/ },
  { name: "GitHub token", re: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/ },
  { name: "cloud access key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: "API secret", re: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { name: "Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
];

// Tests and report fixtures deliberately contain fake keys and tokens. The name check still
// covers them; the built-in credential scan only protects shipping code and docs.
const FIXTURE_DIRS = /^(?:tests|e2e|qa|\.github\/workflows\/fixtures)\//;

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

function normalize(value) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u200f\u200e]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function words(value) {
  return normalize(value).split(" ").filter(Boolean);
}

const plainTerms = (process.env.PENNY_ANON_TERMS ?? "").split(",").map(normalize).filter(Boolean);
const hashedTerms = new Set(
  (process.env.PENNY_ANON_TERM_HASHES ?? process.env.PENNY_ANON_SOURCE_HASHES ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean),
);

export function builtinFinding(line) {
  for (const { name, re } of BUILTIN_PATTERNS) if (re.test(line)) return name;
  return null;
}

export function shouldScanBuiltin(file) {
  return !FIXTURE_DIRS.test(file.replace(/\\/g, "/"));
}

function trackedFiles() {
  try {
    return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" })
      .split("\0")
      .filter(Boolean);
  } catch {
    const out = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith(".") && entry.name !== ".env.example" && entry.name !== ".github")
          continue;
        const full = path.join(dir, entry.name);
        const rel = path.relative(ROOT, full);
        if (entry.isDirectory()) {
          if (!EXCLUDED_DIRS.has(entry.name)) walk(full);
          continue;
        }
        if (TEXT.has(path.extname(entry.name)) || entry.name === ".env.example") out.push(rel);
      }
    };
    walk(ROOT);
    return out;
  }
}

function diffLines() {
  try {
    const diff = execFileSync("git", ["diff", "--unified=0", "--no-color"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    return diff
      .split("\n")
      .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
      .map((line) => line.slice(1));
  } catch {
    return null;
  }
}

function matches(text) {
  const tokens = words(text);
  for (let size = 1; size <= 4; size++) {
    for (let index = 0; index + size <= tokens.length; index++) {
      const phrase = tokens.slice(index, index + size).join(" ");
      if (plainTerms.some((term) => phrase.includes(term))) return phrase;
      if (hashedTerms.has(hash(phrase))) return phrase;
    }
  }
  return null;
}

export function main(argv = process.argv.slice(2)) {
  if (plainTerms.length === 0 && hashedTerms.size === 0) {
    console.log(
      "anonymity: no source hashes configured; scanning for built-in credential patterns",
    );
  }

  const findings = [];
  const secrets = [];
  let scanned = false;

  if (argv.includes("--diff")) {
    const lines = diffLines();
    if (lines == null) {
      console.log("anonymity: no git diff available, scanning tracked files");
    } else {
      scanned = true;
      for (const line of lines) {
        if (matches(line)) findings.push({ file: "(diff)", line: 0 });
        const secret = builtinFinding(line);
        if (secret) secrets.push({ file: "(diff)", line: 0, secret });
      }
    }
  }

  if (!scanned) {
    for (const file of trackedFiles()) {
      if (file === "scripts/check-anonymity.mjs") continue;
      let text;
      try {
        text = fs.readFileSync(path.join(ROOT, file), "utf8");
      } catch {
        continue;
      }
      if (text.includes("\0")) continue;
      const scanBuiltin = shouldScanBuiltin(file);
      const rows = text.split(/\r?\n/);
      for (let index = 0; index < rows.length; index++) {
        if (matches(rows[index])) findings.push({ file, line: index + 1 });
        if (scanBuiltin) {
          const secret = builtinFinding(rows[index]);
          if (secret) secrets.push({ file, line: index + 1, secret });
        }
      }
    }
  }

  if (findings.length > 0 || secrets.length > 0) {
    for (const finding of findings.slice(0, 50))
      console.error(`anonymity: ${finding.file}${finding.line ? `:${finding.line}` : ""}`);
    for (const secret of secrets.slice(0, 50))
      console.error(
        `anonymity: ${secret.file}${secret.line ? `:${secret.line}` : ""} (${secret.secret})`,
      );
    console.error(
      `anonymity: ${findings.length + secrets.length} match(es); remove source-derived names or credentials`,
    );
    process.exit(1);
  }
  console.log("anonymity: no source-derived names or credentials found");
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
