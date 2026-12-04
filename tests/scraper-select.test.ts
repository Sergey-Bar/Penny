import { describe, it, expect } from "vitest";
import { needsSiteIsolationDisabled, usesScraperFork } from "@/server/scrapers/select";

describe("usesScraperFork", () => {
  it("is off by default so existing users keep the library their stored rows came from", () => {
    expect(usesScraperFork("isracard", {})).toBe(false);
    expect(usesScraperFork("max", {})).toBe(false);
  });
  it("routes only Isracard and Max to the fork when PENNY_SCRAPER_FORK=1", () => {
    const env = { PENNY_SCRAPER_FORK: "1" };
    expect(usesScraperFork("isracard", env)).toBe(true);
    expect(usesScraperFork("max", env)).toBe(true);
    expect(usesScraperFork("leumi", env)).toBe(false);
  });
});

describe("needsSiteIsolationDisabled", () => {
  it("disables site isolation only for providers that read cross-origin frames", () => {
    for (const provider of ["cal", "mizrahi", "beinleumi", "massad", "otsarHahayal", "pagi"])
      expect(needsSiteIsolationDisabled(provider), provider).toBe(true);
    for (const provider of ["hapoalim", "leumi", "discount", "isracard", "max", "oneZero"])
      expect(needsSiteIsolationDisabled(provider), provider).toBe(false);
  });
});
