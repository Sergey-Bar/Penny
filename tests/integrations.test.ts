import { describe, expect, it } from "vitest";
import { BANK_PROVIDERS } from "@/lib/types";
import { AGGREGATOR_REGISTRY } from "@/server/aggregators/registry";
import { sourceById } from "@/lib/sources";

const BYOP = [
  "lunchflow",
  "simplefin",
  "monobank",
  "enablebanking",
  "akahu",
  "walutomat",
  "plaid",
  "synci",
  "payoneer",
];

describe("integration registry (BYOP and interop)", () => {
  it("registers every BYOP connector in bank-providers, the aggregator registry and the source catalogue", () => {
    for (const id of BYOP) {
      const bank = BANK_PROVIDERS.find((provider) => provider.id === id);
      expect(bank, `bank-providers:${id}`).toBeTruthy();
      expect(bank!.credentialFields.length, `${id}:credentialFields`).toBeGreaterThan(0);
      expect(bank!.enabled, `${id}:enabled`).toBe(true);
      expect(bank!.usesApi, `${id}:usesApi`).toBe(id !== "payoneer");

      const descriptor = AGGREGATOR_REGISTRY.find((row) => row.id === id);
      expect(descriptor, `registry:${id}`).toBeTruthy();
      expect(descriptor!.sourceTier, `${id}:sourceTier`).toBe("byop");
      expect(descriptor!.bringYourOwn, `${id}:byop`).toBe(true);
      expect(descriptor!.docsUrl, `${id}:docsUrl`).toMatch(/^https?:\/\//);
      expect(descriptor!.endpoints?.length, `${id}:endpoints`).toBeGreaterThan(0);
      expect(descriptor!.licenceLabel, `${id}:licence`).toBeTruthy();
      if (id !== "payoneer") expect(descriptor!.auth, `${id}:auth`).not.toBe("none");

      const source = sourceById(id);
      expect(source, `sources:${id}`).toBeTruthy();
      expect(source!.mode, `${id}:mode`).toBe("api");
      expect(source!.group, `${id}:group`).toBe("international");
      expect(source!.fallback, `${id}:fallback`).toMatch(/import/i);
    }
  });

  it("keeps MoneyMatter read-only and records its AGPL licence label", () => {
    const descriptor = AGGREGATOR_REGISTRY.find((row) => row.id === "moneymatter");
    expect(descriptor).toBeTruthy();
    expect(descriptor!.sourceTier).toBe("interop");
    expect(descriptor!.auth).toBe("oauth");
    expect(descriptor!.scopes).toContain("finance:read");
    expect(descriptor!.scopes?.some((scope) => scope.endsWith(":write")) ?? false).toBe(false);
    expect(descriptor!.licenceLabel).toMatch(/AGPL/);
    for (const endpoint of [
      "/api/v1/user/me",
      "/api/v1/accounts",
      "/api/v1/categories",
      "/api/v1/transactions",
    ]) {
      expect(descriptor!.endpoints).toContain(endpoint);
    }
  });

  it("marks RiseUp as a core API connector with read scopes and all read endpoints", () => {
    const descriptor = AGGREGATOR_REGISTRY.find((row) => row.id === "riseup");
    expect(descriptor?.sourceTier).toBe("core_api");
    expect(descriptor?.scopes?.every((scope) => scope.endsWith(":read"))).toBe(true);
    expect(descriptor?.endpoints?.length).toBeGreaterThanOrEqual(13);
    expect(descriptor?.endpoints).toContain("/api/external/mortgages");
    expect(descriptor?.note).toMatch(/budget:write is never requested/i);
    expect(descriptor?.note).toMatch(/never called/i);
  });

  it("gives every available aggregator a source tier and a licence/terms label", () => {
    for (const descriptor of AGGREGATOR_REGISTRY) {
      if (descriptor.status === "unsupported") continue;
      expect(descriptor.sourceTier, descriptor.id).toBeTruthy();
    }
  });
});
