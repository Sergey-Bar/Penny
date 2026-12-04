import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(file));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(file);
  }
  return out;
}

describe("AI model ids", () => {
  it("are named in one module instead of being copied into every caller", () => {
    const offenders = sourceFiles(path.join(process.cwd(), "src"))
      .filter((file) => !file.endsWith(path.join("server", "ai", "models.ts")))
      .filter((file) =>
        /claude-haiku-4-5-20251001|gpt-4o-mini/.test(fs.readFileSync(file, "utf8")),
      );
    expect(offenders).toEqual([]);
  });
});
