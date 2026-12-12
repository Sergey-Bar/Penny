import { describe, expect, it } from "vitest";
import { compareSemver, parseSemver } from "@/lib/version";

describe("semver for the beta channel", () => {
  it("parses plain and pre-release versions", () => {
    expect(parseSemver("v2.1.0")).toEqual({
      major: 2,
      minor: 1,
      patch: 0,
      prerelease: [],
    });
    expect(parseSemver("2.1.0-beta.2")).toEqual({
      major: 2,
      minor: 1,
      patch: 0,
      prerelease: ["beta", "2"],
    });
    expect(parseSemver("dev")).toBeNull();
    expect(parseSemver("2.1")).toBeNull();
  });

  it("orders pre-releases with semver precedence", () => {
    expect(compareSemver("2.1.0", "2.1.0-beta.2")).toBe(1);
    expect(compareSemver("2.1.0-beta.2", "2.1.0-beta.1")).toBe(1);
    expect(compareSemver("2.1.0-beta.2", "2.0.0")).toBe(1);
    expect(compareSemver("2.1.0-beta.10", "2.1.0-beta.2")).toBe(1);
    expect(compareSemver("2.1.0-alpha", "2.1.0-beta")).toBe(-1);
    expect(compareSemver("2.1.0-beta", "2.1.0-beta.1")).toBe(-1);
    expect(compareSemver("2.1.0", "2.1.0")).toBe(0);
  });
});
