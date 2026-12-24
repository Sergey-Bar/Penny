import { describe, expect, it } from "vitest";
import path from "node:path";
import { pathToFileURL } from "node:url";

const loadSiteCore = async () =>
  (await import(
    pathToFileURL(path.join(process.cwd(), "website", "assets", "calc-core.js")).href
  )) as {
    compute: (
      id: string,
      inputs: Record<string, number>,
    ) => { rows: Record<string, number | null> };
  };

describe("site FIRE calculator", () => {
  it("returns zero instead of Infinity/zero display when withdrawal is zero", async () => {
    const core = await loadSiteCore();
    const result = core.compute("fire", {
      spend: 12_000,
      saved: 200_000,
      monthly: 4_000,
      ret: 5,
      withdraw: 0,
    });
    expect(result.rows.target).toBe(0);
    expect(Number.isFinite(result.rows.target as number)).toBe(true);
  });
});
