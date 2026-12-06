import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(process.cwd(), "src");
// Vendored shadcn primitives size their own controls; they are not page layout.
const ALLOWED_PREFIXES = ["components/ui/"];

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.isFile() && entry.name.endsWith(".tsx") ? [path] : [];
  });
}

/** `w-[NNNpx]` is a fixed width; `max-w-`, `min-w-` and pseudo-element widths are not. */
export function fixedWidthViolations(file: string, source: string): string[] {
  const path = relative(ROOT, file).split(sep).join("/");
  if (ALLOWED_PREFIXES.some((prefix) => path.startsWith(prefix))) return [];
  return (source.match(/(?<!max-)(?<!min-)(?<!after-)w-\[\d+px\]/g) ?? []).map(
    (match) => `${path}: ${match}`,
  );
}

describe("mobile widths", () => {
  it("does not use fixed pixel widths outside the vendored UI primitives", () => {
    const violations = tsxFiles(ROOT).flatMap((file) =>
      fixedWidthViolations(file, readFileSync(file, "utf8")),
    );
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("would catch a new fixed width", () => {
    expect(
      fixedWidthViolations(join(ROOT, "components/example.tsx"), '<div className="w-[240px]" />'),
    ).toEqual(["components/example.tsx: w-[240px]"]);
    expect(
      fixedWidthViolations(
        join(ROOT, "components/example.tsx"),
        '<div className="max-w-[240px]" />',
      ),
    ).toEqual([]);
  });
});
