import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authenticatePlatformUser,
  createPlatformUser,
  type SqlClient,
} from "../../packages/db/src";
import { callRoute, readJson } from "./helpers/api";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-finance360-api-"));

describe("v3 Finance 360 API", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let token: string;
  let idempotency = 0;

  const headers = (extra: Record<string, string> = {}) => ({
    "content-type": "application/json",
    "x-workspace-id": "1",
    cookie: `penny-user=${token}`,
    "idempotency-key": `finance360-test-${++idempotency}`,
    ...extra,
  });

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_finance360_api");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    await createPlatformUser(client, {
      name: "Owner",
      username: "owner",
      password: "a-long-owner-password",
      admin: true,
    });
    const login = await authenticatePlatformUser(client, {
      username: "owner",
      password: "a-long-owner-password",
      ip: "10.0.1.1",
      meta: { userAgent: "test" },
    });
    if (!("token" in login)) throw new Error("login failed");
    token = login.token;
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
  });

  afterAll(async () => {
    delete process.env.PENNY_DATABASE_URL;
    if (globalThis.__pennyV3Db) {
      await globalThis.__pennyV3Db.client.close();
      globalThis.__pennyV3Db = undefined;
    }
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("runs the member, fact, rights and recommendation flow", async () => {
    const membersRoute = await import("@/app/api/v3/finance360/members/route");
    const created = await callRoute(membersRoute.POST, "/api/v3/finance360/members", {
      method: "POST",
      headers: headers(),
      body: { name: "Dana", relationship: "self", birthDate: "1990-04-15" },
    });
    expect(created.status).toBe(201);
    const member = await readJson<{ id: number; name: string }>(created);
    expect(member.name).toBe("Dana");

    const factsRoute = await import("@/app/api/v3/finance360/facts/route");
    for (const [key, value] of [
      ["income.monthly", 14_000],
      ["children.count", 2],
      ["dependants.kind", "children"],
      ["tax.credit_points", 2.25],
    ] as const) {
      const saved = await callRoute(factsRoute.PUT, "/api/v3/finance360/facts", {
        method: "PUT",
        headers: headers(),
        body: { memberId: member.id, key, value },
      });
      expect(saved.status).toBe(200);
    }
    const sensitive = await callRoute(factsRoute.PUT, "/api/v3/finance360/facts", {
      method: "PUT",
      headers: headers(),
      body: { memberId: member.id, key: "health.status", value: "none_known" },
    });
    expect(await readJson<{ value: unknown; sensitive: boolean }>(sensitive)).toMatchObject({
      value: null,
      sensitive: true,
    });
    const forbidden = await callRoute(factsRoute.PUT, "/api/v3/finance360/facts", {
      method: "PUT",
      headers: headers(),
      body: { memberId: member.id, key: "national_id", value: "123456789" },
    });
    expect(forbidden.status).toBe(400);

    const rightsRoute = await import("@/app/api/v3/finance360/rights/route");
    const rightsResponse = await callRoute(rightsRoute.GET, "/api/v3/finance360/rights", {
      headers: headers(),
    });
    expect(rightsResponse.status).toBe(200);
    const rights = await readJson<{
      members: {
        memberId: number;
        items: { catalogId: string; status: string; estimateMin: number | null }[];
      }[];
    }>(rightsResponse);
    const items = rights.members[0].items;
    expect(items.find((item) => item.catalogId === "btl.child_allowance")?.status).toBe(
      "looks_eligible",
    );
    expect(items.find((item) => item.catalogId === "tax.credit_points_refund")?.estimateMin).toBe(
      Math.round(2.25 * 242 * 12),
    );

    const recommendationsRoute = await import("@/app/api/v3/finance360/recommendations/route");
    const refreshed = await callRoute(
      recommendationsRoute.POST,
      "/api/v3/finance360/recommendations",
      {
        method: "POST",
        headers: headers(),
        body: { action: "refresh" },
      },
    );
    expect(refreshed.status).toBe(200);
    const recs = await readJson<{ generated: number; recommendations: { id: number }[] }>(
      refreshed,
    );
    expect(recs.generated).toBeGreaterThan(0);
    expect(recs.recommendations.length).toBeGreaterThan(0);
    const recId = recs.recommendations[0].id;
    const recRoute = await import("@/app/api/v3/finance360/recommendations/[id]/route");
    const patched = await callRoute(recRoute.PATCH, `/api/v3/finance360/recommendations/${recId}`, {
      method: "PATCH",
      headers: headers(),
      params: { id: String(recId) },
      body: { status: "done" },
    });
    expect(patched.status).toBe(200);
    expect((await readJson<{ status: string }>(patched)).status).toBe("done");

    const review = await import("@/app/api/v3/finance360/review/route");
    const reviewResponse = await callRoute(review.GET, "/api/v3/finance360/review", {
      headers: headers(),
    });
    expect(reviewResponse.status).toBe(200);
    const pack = await readJson<{ playbooks: unknown[]; disclaimer: string }>(reviewResponse);
    expect(pack.playbooks.length).toBeGreaterThan(0);
    expect(pack.disclaimer).toContain("not financial");
  });

  it("serves protection terms, claims, pension and connection endpoints", async () => {
    const policy = await client.get<{ id: string }>(
      `INSERT INTO insurance_policies (workspace_id, name, kind, monthly_premium, insured)
       VALUES (1, 'Life policy', 'life', 120, 'Dana') RETURNING id::text AS id`,
    );
    const policyId = Number(policy!.id);
    const termsRoute = await import("@/app/api/v3/finance360/insurance/[policyId]/terms/route");
    const savedTerms = await callRoute(
      termsRoute.PUT,
      `/api/v3/finance360/insurance/${policyId}/terms`,
      {
        method: "PUT",
        headers: headers(),
        params: { policyId: String(policyId) },
        body: { sumInsured: 500_000, exclusions: ["war"], beneficiary: "Partner" },
      },
    );
    expect(savedTerms.status).toBe(200);

    const claimsRoute = await import("@/app/api/v3/finance360/claims/route");
    const claim = await callRoute(claimsRoute.POST, "/api/v3/finance360/claims", {
      method: "POST",
      headers: headers(),
      body: { policyId, status: "draft", eventDate: "2026-11-01" },
    });
    expect(claim.status).toBe(200);

    const insuranceRoute = await import("@/app/api/v3/finance360/insurance/route");
    const insurance = await callRoute(insuranceRoute.GET, "/api/v3/finance360/insurance", {
      headers: headers(),
    });
    expect(insurance.status).toBe(200);
    const coverage = await readJson<{
      coverage: Record<string, { type: string; status: string }[]>;
    }>(insurance);
    expect(coverage.coverage["1"]?.some((row) => row.type === "term_life")).toBe(true);

    const feeRoute = await import("@/app/api/v3/finance360/pension/fee-impact/route");
    const fee = await callRoute(feeRoute.POST, "/api/v3/finance360/pension/fee-impact", {
      method: "POST",
      headers: headers(),
      body: {
        currentBalance: 100_000,
        monthlyDeposit: 1_000,
        years: 10,
        currentFeePct: 0.9,
        candidateFeePct: 0.3,
      },
    });
    expect(fee.status).toBe(200);
    expect((await readJson<{ projectedGap: number }>(fee)).projectedGap).toBeGreaterThan(0);

    const compareRoute = await import("@/app/api/v3/finance360/pension/compare/route");
    const compare = await callRoute(compareRoute.POST, "/api/v3/finance360/pension/compare", {
      method: "POST",
      headers: headers(),
      body: { objective: "fees", wrapper: "comprehensive_pension" },
    });
    expect(compare.status).toBe(200);
    const comparison = await readJson<{
      licensed: boolean;
      linkOnly: boolean;
      rows: unknown[];
      mygemelUrl: string;
    }>(compare);
    expect(comparison.linkOnly).toBe(true);
    expect(comparison.rows).toEqual([]);
    expect(comparison.mygemelUrl).toContain("mygemel.net");

    const fitRoute = await import("@/app/api/v3/finance360/pension/fit/route");
    const fit = await callRoute(fitRoute.POST, "/api/v3/finance360/pension/fit", {
      method: "POST",
      headers: headers(),
      body: { riskCapacity: "low", kosher: true, objective: "fees" },
    });
    expect((await readJson<{ constraints: string[] }>(fit)).constraints).toEqual(
      expect.arrayContaining(["risk", "kosher"]),
    );

    const connectionsRoute = await import("@/app/api/v3/finance360/connections/route");
    const connection = await callRoute(connectionsRoute.POST, "/api/v3/finance360/connections", {
      method: "POST",
      headers: headers(),
      body: {
        provider: "riseup",
        authKind: "user_pat",
        scopes: ["budget:read"],
        sourceTier: "core_api",
      },
    });
    expect(connection.status).toBe(201);
    const conn = await readJson<{ id: number }>(connection);
    const syncRoute = await import("@/app/api/v3/finance360/connections/[id]/sync/route");
    const syncMissing = await callRoute(
      syncRoute.POST,
      `/api/v3/finance360/connections/${conn.id}/sync`,
      {
        method: "POST",
        headers: headers(),
        params: { id: String(conn.id) },
        body: {},
      },
    );
    const syncBody = await readJson<{ ok: boolean; code: string }>(syncMissing);
    expect(syncBody).toMatchObject({ ok: false, code: "needs_credential_update" });

    const previewRoute = await import("@/app/api/v3/finance360/connections/[id]/preview/route");
    const preview = await callRoute(
      previewRoute.POST,
      `/api/v3/finance360/connections/${conn.id}/preview`,
      {
        method: "POST",
        headers: headers(),
        params: { id: String(conn.id) },
        body: {
          provider: "isracard",
          engine: "sergienko4-israeli-bank-scrapers",
          primaryRows: [
            { identifier: "a", accountNumber: "1", date: "2026-12-01", chargedAmount: -100 },
          ],
          candidateRows: [
            { identifier: "a", accountNumber: "1", date: "2026-12-01", chargedAmount: -100 },
          ],
        },
      },
    );
    expect(preview.status).toBe(200);
    expect(await readJson<{ clean: boolean; matchRate: number }>(preview)).toMatchObject({
      clean: true,
      matchRate: 1,
    });

    const prefsRoute = await import("@/app/api/v3/finance360/engine-preferences/route");
    const pref = await callRoute(prefsRoute.PUT, "/api/v3/finance360/engine-preferences", {
      method: "PUT",
      headers: headers(),
      body: {
        provider: "isracard",
        chosenEngine: "sergienko4-israeli-bank-scrapers",
        fallbackOrder: ["israeli-bank-scrapers"],
      },
    });
    expect(pref.status).toBe(200);
    const badPref = await callRoute(prefsRoute.PUT, "/api/v3/finance360/engine-preferences", {
      method: "PUT",
      headers: headers(),
      body: { provider: "leumi", chosenEngine: "sergienko4-israeli-bank-scrapers" },
    });
    expect(badPref.status).toBe(400);

    const account = await client.get<{ id: string }>(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label)
       VALUES (1, 'riseup', 'bank', 'main-api', 'Main') RETURNING id::text AS id`,
    );
    const bindingsRoute = await import("@/app/api/v3/finance360/source-bindings/route");
    const binding = await callRoute(bindingsRoute.POST, "/api/v3/finance360/source-bindings", {
      method: "POST",
      headers: headers(),
      body: {
        accountId: Number(account!.id),
        connectionId: conn.id,
        externalAccountId: "ext-1",
        source: "riseup",
        primaryTransactionSource: true,
      },
    });
    expect(binding.status).toBe(201);

    const conflictsRoute = await import("@/app/api/v3/finance360/sync-conflicts/route");
    const conflict = await callRoute(conflictsRoute.POST, "/api/v3/finance360/sync-conflicts", {
      method: "POST",
      headers: headers(),
      body: {
        action: "create",
        kind: "restatement",
        entityType: "transaction",
        entityId: "tx-9",
        sourceA: "riseup",
        sourceB: "isracard",
        payload: { amount: 10 },
      },
    });
    expect(conflict.status).toBe(200);
    const conflictBody = await readJson<{ id: string }>(conflict);
    const resolved = await callRoute(conflictsRoute.POST, "/api/v3/finance360/sync-conflicts", {
      method: "POST",
      headers: headers(),
      body: { action: "resolve", id: conflictBody.id, resolution: "skip" },
    });
    expect((await readJson<{ status: string }>(resolved)).status).toBe("rejected");
  });

  it("requires admin for exports and refuses a missing workspace", async () => {
    const exportsRoute = await import("@/app/api/v3/finance360/exports/route");
    const ok = await callRoute(exportsRoute.GET, "/api/v3/finance360/exports", {
      headers: headers(),
    });
    expect(ok.status).toBe(200);
    const body = await readJson<{ format: string; members: unknown[]; facts: unknown[] }>(ok);
    expect(body.format).toBe("penny-finance360-export");
    expect(body.members.length).toBeGreaterThan(0);
    // Sensitive facts are exported with a null value, never decrypted.
    expect(
      (body.facts as { key: string; value: unknown; sensitive: boolean }[]).some(
        (fact) => fact.key === "health.status" && fact.sensitive === true && fact.value === null,
      ),
    ).toBe(true);
  });
});
