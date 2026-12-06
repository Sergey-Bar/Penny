import { describe, expect, it } from "vitest";
import { AGGREGATOR_REGISTRY } from "@/server/aggregators/registry";

describe("aggregator registry contract", () => {
  it("declares how every provider is read", () => {
    for (const provider of AGGREGATOR_REGISTRY) {
      expect(["api", "file", "both"], provider.id).toContain(provider.readMode);
    }
  });

  it("gives every provider at least one working action", () => {
    for (const provider of AGGREGATOR_REGISTRY) {
      const hasDocs = Boolean(provider.docsUrl);
      const hasApi = provider.readMode !== "file" && (provider.endpoints?.length ?? 0) > 0;
      const hasImport = provider.readMode !== "api" || provider.importOnly === true;
      expect(hasDocs || hasApi || hasImport, provider.id).toBe(true);
    }
  });

  it("never marks an unsupported provider as available", () => {
    expect(AGGREGATOR_REGISTRY.filter((p) => p.status === "available")).not.toHaveLength(0);
    expect(
      AGGREGATOR_REGISTRY.filter((p) => p.status === "available" && p.importOnly === true),
    ).toEqual([]);
  });
});
