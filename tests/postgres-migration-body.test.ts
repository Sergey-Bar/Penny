import { describe, expect, it } from "vitest";
import { migrationBody, readMigrations } from "@penny/db";

const file = (sql: string) => ({ name: "x.sql", sql, checksum: "" });

describe("migrationBody", () => {
  it("strips each shipped file's own transaction, so the runner can record it inside one", () => {
    for (const migration of readMigrations()) {
      const body = migrationBody(migration);
      expect(body, migration.name).not.toMatch(/^\s*(BEGIN|COMMIT)\s*;\s*$/im);
    }
  });

  it("keeps PL/pgSQL BEGIN blocks and files without a transaction as they are", () => {
    const fn = "CREATE FUNCTION f() RETURNS void AS $$\nBEGIN\n  NULL;\nEND;\n$$ LANGUAGE plpgsql;";
    expect(migrationBody(file(fn))).toBe(fn);
    expect(migrationBody(file(`BEGIN;\n${fn}\nCOMMIT;\n`))).toContain("BEGIN\n  NULL;");
  });

  it("refuses a file whose transaction it cannot find exactly", () => {
    expect(() => migrationBody(file("BEGIN;\nSELECT 1;\nCOMMIT;\nBEGIN;\nSELECT 2;\nCOMMIT;"))).toThrow(
      /exactly one/,
    );
  });
});
