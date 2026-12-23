import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SITE = "website";
const CONTENT = join("scripts", "site", "content");
const BANNED = ["pip.js", "pip-pet", "docs-pip-assistant", "PENNY_PIP", "penny.site.pip"];
const RETIRED_PAGES = [
  "website/docs-pip-assistant.html",
  "website/en/docs-pip-assistant.html",
  "website/ru/docs-pip-assistant.html",
  "website/fr/docs-pip-assistant.html",
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return files(full);
    return [full];
  });
}

describe("public site has no Pip widget or references", () => {
  it("removes the Pip assets and BoopFace bundle", () => {
    expect(existsSync("website/assets/pip.js")).toBe(false);
    expect(existsSync("website/assets/boopface")).toBe(false);
  });

  it("keeps no Pip scan tokens in built site files", () => {
    const offenders: string[] = [];
    for (const file of files(SITE)) {
      const path = file.replace(/\\/g, "/");
      if (RETIRED_PAGES.includes(path)) continue;
      const text = readFileSync(file, "utf8");
      for (const token of BANNED) {
        if (text.includes(token)) offenders.push(`${relative(".", file)}: ${token}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("keeps the retired Pip page as a noindex redirect to AI and MCP", () => {
    for (const page of RETIRED_PAGES) {
      expect(existsSync(page), page).toBe(true);
      const html = readFileSync(page, "utf8");
      expect(html).toContain('content="noindex,follow"');
      expect(html).toContain("docs-ai-and-mcp.html");
    }
  });

  it("keeps no Pip scan tokens in site content sources", () => {
    const offenders: string[] = [];
    for (const file of files(CONTENT)) {
      if (!file.endsWith(".mjs") && !file.endsWith(".json")) continue;
      const text = readFileSync(file, "utf8");
      for (const token of BANNED) {
        if (text.includes(token)) offenders.push(`${relative(".", file)}: ${token}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
