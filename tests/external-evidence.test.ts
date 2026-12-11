import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import index from "../docs/qa/evidence/external/index.json";

const DIR = path.resolve(process.cwd(), "docs", "qa", "evidence", "external");
const REQUIRED = [
  "MKT-01",
  "MKT-02",
  "MKT-03",
  "MKT-04",
  "MKT-07",
  "SEC-04",
  "DOC-08",
  "PLAT-02",
  "IN-02",
  "DOC-04",
];

describe("external evidence packs", () => {
  it("lists every external issue exactly once", () => {
    const ids = index.items.map((item) => item.id);
    expect(ids.sort()).toEqual([...REQUIRED].sort());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has a pack file that names its id", () => {
    for (const item of index.items) {
      const file = path.join(DIR, item.pack);
      expect(fs.existsSync(file), `${item.id} pack`).toBe(true);
      expect(fs.readFileSync(file, "utf8")).toContain(item.id);
    }
  });

  it("does not claim collection while the artefacts are missing", () => {
    for (const item of index.items) {
      if (item.status !== "collected") continue;
      expect(
        fs.existsSync(path.join(DIR, item.artifacts, "summary.md")),
        `${item.id} summary`,
      ).toBe(true);
    }
  });

  it("states the no-fabrication rule", () => {
    expect(index.rule).toMatch(/never fabricates/i);
  });
});
