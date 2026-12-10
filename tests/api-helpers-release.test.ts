import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getMcpDrafts,
  decideMcpDraft,
  getHouseholdShares,
  setHouseholdShare,
  previewWorkspaceSplit,
  applyWorkspaceSplit,
  getManagedPeople,
  createManagedPerson,
  saveAiConfig,
  testAiConfig,
  updateCategoryVatDeductible,
  undoRuleApplication,
  getVaultDocuments,
  deleteVaultDocument,
  getTaxCenter,
  createTaxLot,
  sellTaxLots,
  createTaxDividend,
  getResourceSnapshots,
  takeResourceSnapshot,
  getExternalPayments,
  createExternalPayment,
  deleteExternalPayment,
  getChildSupport,
  createChildSupport,
  deleteChildSupport,
  addChildSupportPayment,
  getCareCosts,
  createCareCost,
  deleteCareCost,
} from "@/lib/api";

const calls: { url: string; init: RequestInit }[] = [];
const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
  calls.push({ url: String(url), init: init ?? {} });
  return Promise.resolve(
    new Response(JSON.stringify({ ok: true, drafts: [], accounts: [], people: [] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  );
});

beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("release API helpers", () => {
  it("calls the MCP draft endpoints", async () => {
    await getMcpDrafts();
    await decideMcpDraft(7, "approve");
    expect(calls[0]).toMatchObject({ url: "/api/mcp/drafts?status=pending" });
    expect(calls[1]).toMatchObject({ url: "/api/mcp/drafts/7", init: { method: "PATCH" } });
    expect(JSON.parse(String(calls[1].init.body))).toEqual({ action: "approve" });
  });

  it("calls the household share endpoints", async () => {
    await getHouseholdShares();
    await setHouseholdShare({ accountId: 1, visibility: "private", ownerMemberId: "dana" });
    expect(calls[0].url).toBe("/api/household/shares");
    expect(calls[1]).toMatchObject({ url: "/api/household/shares", init: { method: "PUT" } });
    expect(JSON.parse(String(calls[1].init.body))).toEqual({
      accountId: 1,
      visibility: "private",
      ownerMemberId: "dana",
    });
  });

  it("calls the workspace split preview and apply", async () => {
    await previewWorkspaceSplit([1, 2]);
    await applyWorkspaceSplit([1], "My share");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ preview: true, accountIds: [1, 2] });
    expect(JSON.parse(String(calls[1].init.body))).toEqual({ accountIds: [1], name: "My share" });
  });

  it("calls the managed-person endpoints", async () => {
    await getManagedPeople();
    await createManagedPerson({ personName: "Ruth", poaStatus: "active" });
    expect(calls[0].url).toBe("/api/managed");
    expect(calls[1]).toMatchObject({ url: "/api/managed", init: { method: "POST" } });
  });

  it("saves and tests an AI provider", async () => {
    await saveAiConfig({ provider: "gemini_api", apiKey: "k" });
    await testAiConfig({ provider: "openai_compatible", apiKey: "k", baseUrl: "https://x/v1" });
    expect(calls[0].url).toBe("/api/setup/ai");
    expect(calls[1].url).toBe("/api/setup/ai/test");
    expect(JSON.parse(String(calls[1].init.body))).toMatchObject({ provider: "openai_compatible" });
  });

  it("calls the tax, vault, household and care API helpers", async () => {
    await updateCategoryVatDeductible(1, true);
    await undoRuleApplication("token");
    await getVaultDocuments();
    await deleteVaultDocument(2);
    await getTaxCenter();
    await createTaxLot({ symbol: "VTI" });
    await sellTaxLots({ lotId: 1, units: 1 });
    await createTaxDividend({ amount: 10 });
    await getResourceSnapshots();
    await takeResourceSnapshot("Q4");
    await getExternalPayments();
    await createExternalPayment({ name: "School" });
    await deleteExternalPayment(3);
    await getChildSupport();
    await createChildSupport({ name: "Child" });
    await deleteChildSupport(4);
    await addChildSupportPayment(4, { amount: 100 });
    await getCareCosts();
    await createCareCost({ name: "Aide" });
    await deleteCareCost(5);
    expect(calls).toHaveLength(20);
    expect(calls[0].url).toContain("/api/categories/1");
    expect(calls[1].url).toBe("/api/rules/undo");
    expect(calls[3].init.method).toBe("DELETE");
  });
});
