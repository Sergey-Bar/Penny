import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RELEASE_ROUTES, releaseRoutePath } from "../e2e/fixtures/release-routes";

const APP = path.join(process.cwd(), "src", "app");

function pageFile(route: string): string {
  const clean = releaseRoutePath(route);
  return path.join(APP, clean === "/" ? "" : clean.replace(/^\//, ""), "page.tsx");
}

describe("release routes", () => {
  it("has exactly 40 release-critical routes", () => {
    expect(RELEASE_ROUTES).toHaveLength(40);
    expect(new Set(RELEASE_ROUTES).size).toBe(40);
  });

  it("every release route resolves to a page in the app tree", () => {
    for (const route of RELEASE_ROUTES) {
      expect(fs.existsSync(pageFile(route)), `${route} has no page.tsx`).toBe(true);
    }
  });
});
