import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(process.cwd(), "src");

/** Brand art, the standalone error shell, theme-color meta and the printable legacy document. */
const HEX_ALLOWLIST = new Set([
  "app/global-error.tsx",
  "app/layout.tsx",
  "components/profiles/profile-avatar.tsx",
  "components/settings/lan-access-card.tsx",
  "components/settings/legacy-document.tsx",
]);

const UI_PREFIX = "components/ui/";

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.isFile() && entry.name.endsWith(".tsx") ? [path] : [];
  });
}

const relativePath = (file: string) => relative(ROOT, file).split(sep).join("/");

export function themeViolations(file: string, source: string): string[] {
  const path = relativePath(file);
  const violations: string[] = [];
  if (!HEX_ALLOWLIST.has(path)) {
    for (const hex of source.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []) {
      violations.push(`${path}: hex ${hex}`);
    }
  }
  for (const size of source.match(/text-\[\d+(?:\.\d+)?px\]/g) ?? []) {
    violations.push(`${path}: arbitrary size ${size}`);
  }
  if (!path.startsWith(UI_PREFIX)) {
    for (const utility of source.match(
      /(?<![-:\w])(?:pl|pr)-[1-9]\d*|(?<![-:\w])(?:left|right)-[0-9]/g,
    ) ?? []) {
      violations.push(`${path}: physical direction ${utility}`);
    }
  }
  return violations;
}

describe("theme hygiene", () => {
  it("keeps hex colours, arbitrary font sizes and physical RTL utilities out of components", () => {
    const violations = tsxFiles(ROOT).flatMap((file) =>
      themeViolations(file, readFileSync(file, "utf8")),
    );
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("would catch a regression in each class", () => {
    const file = join(ROOT, "components/example.tsx");
    expect(themeViolations(file, '<div className="text-[13px] pl-2 bg-[#fff]" />')).toEqual([
      "components/example.tsx: hex #fff",
      "components/example.tsx: arbitrary size text-[13px]",
      "components/example.tsx: physical direction pl-2",
    ]);
    expect(themeViolations(file, '<div className="text-footnote ps-2 bg-card" />')).toEqual([]);
  });
});
