import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) return walk(path);
    return /\.(ts|tsx)$/.test(entry) ? [path] : [];
  });
}

describe("money formatter guard", () => {
  it("keeps Intl currency formatting inside money.ts", () => {
    const offenders = walk("src")
      .filter((file) => !file.replace(/\\/g, "/").endsWith("src/lib/money.ts"))
      .filter((file) => /style:\s*["']currency["']/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});
