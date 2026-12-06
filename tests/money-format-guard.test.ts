import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(process.cwd(), "src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.isFile() && /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

/**
 * Money formatting lives in one module. Dates are the only allowed `.toLocaleString` caller,
 * and only through the date helper; `Intl.NumberFormat` has no exceptions.
 */
export function inlineFormattingViolations(file: string, source: string): string[] {
  const path = relative(ROOT, file).split(sep).join("/");
  if (path === "lib/money.ts") return [];
  const violations: string[] = [];
  if (/Intl\.NumberFormat/.test(source)) violations.push(`${path}: Intl.NumberFormat`);
  if (/\.toLocaleString\s*\(/.test(source) && path !== "lib/formatters.ts") {
    violations.push(`${path}: toLocaleString`);
  }
  return violations;
}

describe("money formatting guard", () => {
  it("only src/lib/money.ts formats money", () => {
    const violations = sourceFiles(ROOT).flatMap((file) =>
      inlineFormattingViolations(file, readFileSync(file, "utf8")),
    );
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("would catch a new inline formatter", () => {
    expect(
      inlineFormattingViolations(
        join(ROOT, "components/example.tsx"),
        "const x = new Intl.NumberFormat('he').format(1);",
      ),
    ).toEqual(["components/example.tsx: Intl.NumberFormat"]);
    expect(
      inlineFormattingViolations(
        join(ROOT, "components/example.tsx"),
        "amount.toLocaleString('he')",
      ),
    ).toEqual(["components/example.tsx: toLocaleString"]);
  });
});
