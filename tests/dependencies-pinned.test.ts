import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};
const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8")) as {
  packages: Record<
    string,
    {
      version?: string;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    }
  >;
};

describe("dependency pinning", () => {
  it("uses exact versions in both dependency blocks", () => {
    const loose = [
      ...Object.entries(pkg.dependencies),
      ...Object.entries(pkg.devDependencies),
    ].filter(([, range]) => /^[\^~]/.test(range));
    expect(loose, loose.map(([name, range]) => `${name}@${range}`).join("\n")).toEqual([]);
  });

  it("keeps the lockfile root ranges and resolved versions in step", () => {
    const rootLock = lock.packages[""];
    for (const [name, range] of Object.entries(pkg.dependencies)) {
      expect(rootLock.dependencies?.[name], `${name} root lock range`).toBe(range);
      expect(lock.packages[`node_modules/${name}`]?.version, `${name} resolved`).toBe(range);
    }
    for (const [name, range] of Object.entries(pkg.devDependencies)) {
      expect(rootLock.devDependencies?.[name], `${name} root lock range`).toBe(range);
      expect(lock.packages[`node_modules/${name}`]?.version, `${name} resolved`).toBe(range);
    }
  });
});
