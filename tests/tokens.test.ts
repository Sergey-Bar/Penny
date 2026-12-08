import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync("src/app/tokens.css", "utf8");
const website = readFileSync("website/tokens.css", "utf8");

describe("shared design tokens", () => {
  it("generates the website copy from the app source", () => {
    expect(website.endsWith(source)).toBe(true);
    for (const token of [
      "--penny-brand",
      "--penny-ok",
      "--penny-warn",
      "--penny-alert",
      "--penny-radius-m",
      "--penny-ease",
      "--penny-text-caption",
      "--penny-navy",
      "--penny-teal",
      "--penny-bronze",
      "--penny-cream",
      "--penny-mist",
      "--penny-surface",
      "--penny-shadow-m",
    ]) {
      expect(source).toContain(`${token}:`);
    }
  });

  it("keeps a 12px type floor and a three-speed motion scale", () => {
    expect(source).toContain("--penny-text-caption: 0.75rem");
    expect(source).toContain("--penny-press:");
    expect(source).toContain("--penny-open:");
    expect(source).toContain("--penny-ease:");
  });
});
