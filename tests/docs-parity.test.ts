import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  diffPageSets,
  diffPair,
  hasLanguageLink,
  parseDoc,
  sectionNumbers,
} from "../scripts/lib/docs-parity.mjs";

const heText = `<div dir="rtl">

# מדריך

[English](guide.en.md)

## 1. התקנה

\`\`\`bash
npm install   # התקנה
npm run dev
\`\`\`

ראו [קישור](other.md) ו-[אתר](https://example.com).
`;

const enText = `# Guide

[עברית](guide.md)

## 1. Install

\`\`\`bash
npm install   # install
npm run dev
\`\`\`

See [link](other.md) and [site](https://example.com).
`;

describe("docs parity", () => {
  it("parses headings outside fences and shell commands without comments", () => {
    const doc = parseDoc(heText);
    expect(doc.headings.map((heading: { text: string }) => heading.text)).toEqual([
      "מדריך",
      "1. התקנה",
    ]);
    expect(doc.commands).toEqual(["npm install", "npm run dev"]);
    expect(doc.links).toEqual(["guide.en.md", "other.md"]);
  });

  it("closes a fence only with the same character and at least the same length", () => {
    const doc = parseDoc(
      [
        "````markdown",
        "# not a heading",
        "```bash",
        "npm install",
        "```",
        "````",
        "",
        "# Real heading",
        "",
        "~~~bash",
        "npm test",
        "~~~",
      ].join("\n"),
    );
    expect(doc.headings.map((heading: { text: string }) => heading.text)).toEqual(["Real heading"]);
    expect(doc.commands).toEqual(["npm test"]);
  });

  it("does not close a fence on a different character", () => {
    const doc = parseDoc("```bash\nnpm test\n~~~\n# still code\n```\n# After");
    // If "~~~" closed the block, "# still code" would be a heading and "# After" fence content.
    expect(doc.headings.map((heading: { text: string }) => heading.text)).toEqual(["After"]);
    expect(doc.commands).toEqual(["npm test", "~~~"]);
  });

  it("keeps quoted arguments and only ignores real trailing comments", () => {
    const he = '## 1. One\n\n```bash\ngit commit -m "fix #676"  # תיקון\ngit log\n```';
    const en = '## 1. One\n\n```bash\ngit commit -m "fix #702"  # fix\ngit log\n```';
    expect(parseDoc(he).commands).toEqual(['git commit -m "fix #676"', "git log"]);
    expect(parseDoc('```bash\ngit commit -m "two  spaces"\n```').commands).toEqual([
      'git commit -m "two  spaces"',
    ]);
    expect(diffPair("guide.md", "guide.en.md", he, en)).toContainEqual({
      kind: "command",
      detail: 'guide.en.md is missing: git commit -m "fix #676"',
    });
  });

  it("keeps escaped spaces distinct while still collapsing plain whitespace", () => {
    expect(parseDoc("```bash\ncd my\\ folder\n```").commands).toEqual(["cd my\\ folder"]);
    expect(parseDoc("```bash\ncd my\\  folder\n```").commands).toEqual(["cd my\\  folder"]);
    expect(parseDoc("```bash\ncd   my    folder\n```").commands).toEqual(["cd my folder"]);
  });

  it("accepts a translated pair with the same skeleton, links and commands", () => {
    expect(diffPair("guide.md", "guide.en.md", heText, enText)).toEqual([]);
  });

  it("reports a missing section", () => {
    const shorter = enText.replace("## 1. Install", "## Install");
    expect(diffPair("guide.md", "guide.en.md", heText, shorter)).toContainEqual(
      expect.objectContaining({ kind: "section" }),
    );
  });

  it("accepts one side opening with an H1 title and the other starting at a section", () => {
    const noTitle = enText.replace("# Guide\n\n", "");
    expect(diffPair("guide.md", "guide.en.md", heText, noTitle)).toEqual([]);
  });

  it("reports a command that only one language runs", () => {
    const missingInEn = enText.replace("npm run dev", "");
    expect(diffPair("guide.md", "guide.en.md", heText, missingInEn)).toContainEqual({
      kind: "command",
      detail: "guide.en.md is missing: npm run dev",
    });
    const missingInHe = heText.replace("npm run dev", "");
    expect(diffPair("guide.md", "guide.en.md", missingInHe, enText)).toContainEqual({
      kind: "command",
      detail: "guide.md is missing: npm run dev",
    });
  });

  it("requires a link to the twin in both directions", () => {
    const oneWay = enText.replace("[עברית](guide.md)", "");
    expect(diffPair("guide.md", "guide.en.md", heText, oneWay)).toContainEqual(
      expect.objectContaining({ kind: "language-link" }),
    );
    expect(hasLanguageLink(["./guide.en.md"], "docs/guide.en.md", "docs/guide.md")).toBe(true);
    expect(hasLanguageLink(["guide.md#top"], "guide.md", "guide.en.md")).toBe(true);
  });

  it("compares the full path of a language link, not just the file name", () => {
    expect(hasLanguageLink(["../README.md"], "README.md", "docs/README.he.md")).toBe(true);
    expect(hasLanguageLink(["docs/README.md"], "README.md", "README.en.md")).toBe(false);
  });

  it("numbers sections in document order", () => {
    const doc = parseDoc("## 1. One\n### 1.1 Child\n## 2. Two");
    expect(sectionNumbers(doc.headings)).toEqual(["1", "1.1", "2"]);
  });

  it("reports a website page that exists in one language only", () => {
    expect(diffPageSets(["index.html", "faq.html"], ["index.html"])).toEqual({
      missingInEn: ["faq.html"],
      missingInHe: [],
    });
    expect(diffPageSets([], ["index.html"])).toEqual({
      missingInEn: [],
      missingInHe: ["index.html"],
    });
  });
});

describe("bilingual docs on disk", () => {
  const root = process.cwd();
  const manifest = JSON.parse(readFileSync(path.join(root, "docs/i18n/pairs.json"), "utf8")) as {
    pairs: { he: string; en: string }[];
  };

  it("has a manifest with a Hebrew and an English side for every pair", () => {
    expect(manifest.pairs.length).toBeGreaterThan(0);
    for (const pair of manifest.pairs) {
      expect(pair.he).toMatch(/\.md$/);
      expect(pair.en).toMatch(/\.md$/);
    }
  });

  it("compares the README Docker install commands from the bash and PowerShell fences", () => {
    const he = readFileSync(path.join(root, "README.md"), "utf8");
    const en = readFileSync(path.join(root, "README.en.md"), "utf8");
    const commands = parseDoc(en).commands;
    expect(commands).toContain(
      "curl -fsSL https://raw.githubusercontent.com/Sergey-Bar/Penny/main/install-docker.sh | bash",
    );
    expect(commands).toContain(
      "irm https://raw.githubusercontent.com/Sergey-Bar/Penny/main/install-docker.ps1 | iex",
    );
    expect(diffPair("README.md", "README.en.md", he, en)).toEqual([]);

    for (const marker of ["install-docker.sh | bash", "install-docker.ps1 | iex"]) {
      const withoutInEn = en
        .split("\n")
        .filter((line) => !line.includes(marker))
        .join("\n");
      expect(diffPair("README.md", "README.en.md", he, withoutInEn)).toContainEqual(
        expect.objectContaining({
          kind: "command",
          detail: expect.stringContaining("README.en.md is missing:"),
        }),
      );
      const withoutInHe = he
        .split("\n")
        .filter((line) => !line.includes(marker))
        .join("\n");
      expect(diffPair("README.md", "README.en.md", withoutInHe, en)).toContainEqual(
        expect.objectContaining({
          kind: "command",
          detail: expect.stringContaining("README.md is missing:"),
        }),
      );
    }
  });

  it("does not accept a content link to docs/README.md as the language link", () => {
    const he = readFileSync(path.join(root, "README.md"), "utf8");
    const en = readFileSync(path.join(root, "README.en.md"), "utf8");
    const withoutLanguageLink = en.replace(/\[[^\]]*\]\(README\.md\)/, "");
    expect(withoutLanguageLink).toContain("docs/README.md");
    expect(diffPair("README.md", "README.en.md", he, withoutLanguageLink)).toContainEqual({
      kind: "language-link",
      detail: "README.en.md does not link to README.md",
    });
  });

  it("keeps every declared pair in parity", () => {
    const problems: string[] = [];
    for (const pair of manifest.pairs) {
      const he = path.join(root, pair.he);
      const en = path.join(root, pair.en);
      if (!existsSync(he) || !existsSync(en)) {
        problems.push(`${pair.he} <-> ${pair.en}: missing file`);
        continue;
      }
      for (const issue of diffPair(
        pair.he,
        pair.en,
        readFileSync(he, "utf8"),
        readFileSync(en, "utf8"),
      )) {
        problems.push(`${issue.kind}: ${issue.detail}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
