import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LEGACY_IMPORT_USAGE, parseLegacyImportArgs } from "../tools/legacy-sqlite-import/args";

const ROOT = process.cwd();

describe("legacy SQLite import tool", () => {
  it("is isolated under tools/ and never imported by runtime code", () => {
    expect(fs.existsSync(path.join(ROOT, "tools/legacy-sqlite-import/index.ts"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "tools/legacy-sqlite-import/README.md"))).toBe(true);
    const references: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        if (["node_modules", ".next", "coverage"].includes(entry.name)) continue;
        const rel = path.posix.join(dir, entry.name);
        if (entry.isDirectory()) walk(rel);
        else if (/\.(ts|tsx|mjs|js)$/.test(entry.name)) {
          const text = fs.readFileSync(path.join(ROOT, rel), "utf8");
          if (
            text.includes("legacy-sqlite-import") &&
            rel !== "tools/legacy-sqlite-import/index.ts" &&
            !rel.startsWith("tests/") &&
            !rel.startsWith("scripts/qa/")
          ) {
            references.push(rel);
          }
        }
      }
    };
    for (const dir of ["src", "packages"]) if (fs.existsSync(path.join(ROOT, dir))) walk(dir);
    expect(references).toEqual([]);
  });

  it("parses safe options and defaults to dry-run", () => {
    const parsed = parseLegacyImportArgs([
      "--source",
      "penny.db",
      "--target",
      "postgres://user:pass@localhost/penny",
    ]);
    expect(parsed.errors).toEqual([]);
    expect(parsed.options).toMatchObject({
      source: "penny.db",
      mode: "dry-run",
      yes: false,
      verifyOnly: false,
      rollback: false,
    });
  });

  it("refuses live without --yes, a secret in argv and a non-PostgreSQL target", () => {
    expect(
      parseLegacyImportArgs([
        "--source",
        "penny.db",
        "--target",
        "postgres://localhost/penny",
        "--live",
      ]).errors,
    ).toContain("--live requires --yes");
    expect(
      parseLegacyImportArgs([
        "--source",
        "penny.db",
        "--target",
        "postgres://localhost/penny",
        "--key",
        "secret",
      ]).errors.join(" "),
    ).toMatch(/PENNY_SQLITE_KEY/);
    expect(
      parseLegacyImportArgs(["--source", "penny.db", "--target", "sqlite:///penny.db"]).errors,
    ).toContain("--target must be a PostgreSQL connection URL");
    expect(parseLegacyImportArgs(["--help"]).help).toBe(true);
    expect(LEGACY_IMPORT_USAGE).toContain("PENNY_SQLITE_KEY");
  });

  it("allows rollback with only the state directory", () => {
    const parsed = parseLegacyImportArgs(["--rollback", "--state-dir", "tmp/state"]);
    expect(parsed.errors).toEqual([]);
    expect(parsed.options).toMatchObject({ rollback: true, stateDir: "tmp/state" });
  });
});
