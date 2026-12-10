import { describe, expect, it } from "vitest";
import { duplicatePrefixes } from "../scripts/check-migrations.mjs";

describe("migration prefixes", () => {
  it("flags two new migrations with the same numeric prefix", () => {
    const duplicates = duplicatePrefixes(["112_a.sql", "112_b.sql", "113_c.sql"]);
    expect(duplicates).toEqual([{ prefix: "112", files: ["112_a.sql", "112_b.sql"] }]);
  });

  it("allows the documented historical 020 and 110 pairs", () => {
    expect(
      duplicatePrefixes(["020_a.sql", "020_b.sql", "110_c.sql", "110_d.sql", "111_e.sql"]),
    ).toEqual([]);
  });

  it("ignores non-migration files", () => {
    expect(duplicatePrefixes(["README.md", "112_a.sql", "112_a.sql.bak"])).toEqual([]);
  });
});
