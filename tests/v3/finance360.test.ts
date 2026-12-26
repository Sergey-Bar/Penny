import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bindAccountSource,
  createConnection,
  createFinanceMember,
  createReviewConflict,
  deleteConnection,
  deleteFinanceMember,
  deleteMemberFact,
  getConnection,
  getPolicyTerms,
  listAccountSources,
  listConnections,
  listEnginePreferences,
  listEntitlements,
  listFinanceMembers,
  listInsuranceClaims,
  listMemberFacts,
  listPensionSnapshots,
  listRecommendations,
  listReviewConflicts,
  resolveReviewConflict,
  saveInsuranceClaim,
  setEnginePreference,
  setPrimarySource,
  setRecommendationStatus,
  undoReviewConflict,
  upsertPensionSnapshot,
  upsertPolicyTerms,
  upsertRecommendations,
  type SqlClient,
} from "../../packages/db/src";
import { evaluateWorkspaceRights, saveMemberFact } from "../../src/server/v3/finance360/service";
import { migrateLegacyHousehold } from "../../src/server/v3/finance360/migrate-legacy";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-finance360-"));

let testDb: TestDatabase;
let owner: SqlClient;
let wsId = "0";
let otherWsId = "0";
let memberId = 0;
let otherMemberId = 0;

describe("v3 Finance 360 storage", () => {
  beforeAll(async () => {
    process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-finance360-"));
    testDb = await createTestDatabase("penny_finance360");
    owner = testDb.owner;
    const ws = await owner.get<{ id: string }>(
      `INSERT INTO workspaces (name, slug) VALUES ('Home', 'home') RETURNING id::text AS id`,
    );
    const other = await owner.get<{ id: string }>(
      `INSERT INTO workspaces (name, slug) VALUES ('Other', 'other') RETURNING id::text AS id`,
    );
    wsId = ws!.id;
    otherWsId = other!.id;
  });

  afterAll(async () => {
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("creates members, stores validated facts, and isolates workspaces", async () => {
    const member = await createFinanceMember(owner, wsId, {
      name: "Dana",
      relationship: "self",
      birthDate: "1990-04-15",
    });
    memberId = member.id;
    expect(member).toMatchObject({ name: "Dana", workspaceId: Number(wsId), visibility: "shared" });
    const other = await createFinanceMember(owner, otherWsId, {
      name: "Other",
      relationship: "self",
    });
    otherMemberId = other.id;

    const saved = await saveMemberFact(owner, wsId, {
      memberId,
      key: "income.monthly",
      value: 14_000,
    });
    expect(saved.value).toBe(14_000);
    expect(saved.sensitive).toBe(false);

    // Sensitive categories are encrypted and never returned as plaintext.
    const sensitive = await saveMemberFact(owner, wsId, {
      memberId,
      key: "health.status",
      value: "none_known",
    });
    expect(sensitive.sensitive).toBe(true);
    expect(sensitive.value).toBeNull();
    const storedRows = await listMemberFacts(owner, wsId, memberId);
    const raw = storedRows.find((row) => row.factKey === "health.status");
    expect(raw?.encrypted?.value).toBeInstanceOf(Buffer);
    const plaintextRow = storedRows.find((row) => row.factKey === "income.monthly");
    expect(plaintextRow?.value).toBe(14_000);

    // A forbidden category is refused before touching storage.
    await expect(
      saveMemberFact(owner, wsId, { memberId, key: "national_id", value: "123" }),
    ).rejects.toMatchObject({
      status: 400,
      code: "forbidden_fact",
    });

    // Another workspace cannot see or mutate this member.
    expect((await listFinanceMembers(owner, otherWsId)).map((m) => m.id)).toEqual([otherMemberId]);
    expect(await deleteFinanceMember(owner, otherWsId, memberId)).toBe(false);
    expect(await deleteMemberFact(owner, otherWsId, memberId, "income.monthly")).toBe(false);

    // A member duplicate fact updates in place.
    await saveMemberFact(owner, wsId, { memberId, key: "income.monthly", value: 15_000 });
    expect((await listMemberFacts(owner, wsId, memberId)).length).toBe(2);
  });

  it("evaluates rights into stored entitlements and tracks applications", async () => {
    await saveMemberFact(owner, wsId, { memberId, key: "children.count", value: 2 });
    await saveMemberFact(owner, wsId, { memberId, key: "dependants.kind", value: "children" });
    await saveMemberFact(owner, wsId, { memberId, key: "tax.credit_points", value: 2.25 });
    const summaries = await evaluateWorkspaceRights(owner, wsId, { memberId, persist: true });
    expect(summaries).toHaveLength(1);
    const stored = await listEntitlements(owner, wsId, memberId);
    expect(stored.length).toBeGreaterThan(30);
    const child = stored.find((row) => row.catalogId === "btl.child_allowance");
    expect(child?.status).toBe("looks_eligible");
    expect(child?.estimateMin).toBe(300);
    const tax = stored.find((row) => row.catalogId === "tax.credit_points_refund");
    expect(tax?.status).toBe("likely");
    expect(tax?.estimateMin).toBe(Math.round(2.25 * 242 * 12));
    const missing = stored.find((row) => row.status === "needs_facts");
    expect(missing?.missingFacts.length).toBeGreaterThan(0);
    // Facts snapshot never contains raw sensitive values.
    expect(JSON.stringify(stored.map((row) => row.factsSnapshot))).not.toContain("none_known");
  });

  it("stores policy terms and claims with audit", async () => {
    const policy = await owner.get<{ id: string }>(
      `INSERT INTO insurance_policies (workspace_id, name, kind, monthly_premium, insured)
       VALUES ($1, 'Life policy', 'life', 120, 'Dana') RETURNING id::text AS id`,
      [wsId],
    );
    const policyId = Number(policy!.id);
    const terms = await upsertPolicyTerms(owner, wsId, policyId, {
      memberId,
      sumInsured: 1_000_000,
      deductible: 0,
      exclusions: ["war"],
      beneficiary: "Partner",
      renewalDate: "2027-01-01",
    });
    expect(terms.sumInsured).toBe(1_000_000);
    expect((await getPolicyTerms(owner, wsId, policyId))?.beneficiary).toBe("Partner");
    expect(await getPolicyTerms(owner, otherWsId, policyId)).toBeNull();

    const claim = await saveInsuranceClaim(owner, wsId, {
      policyId,
      status: "draft",
      eventDate: "2026-11-01",
    });
    expect(claim.status).toBe("draft");
    const updated = await saveInsuranceClaim(owner, wsId, {
      id: claim.id,
      policyId,
      status: "submitted",
      amountClaimed: 500,
      documents: [{ name: "form.pdf" }],
    });
    expect(updated.status).toBe("submitted");
    expect((await listInsuranceClaims(owner, wsId)).map((row) => row.id)).toContain(claim.id);
    expect(await listInsuranceClaims(owner, otherWsId)).toEqual([]);
  });

  it("stores licensed pension snapshots and requires a licence reference", async () => {
    const row = await upsertPensionSnapshot(owner, wsId, {
      fundId: "fund-1",
      manager: "Manager A",
      wrapper: "comprehensive_pension",
      track: "general",
      trackFamily: "general",
      periodMonths: 12,
      returnNet: 0.06,
      feeStructure: { managementPct: 0.5, depositPct: 0 },
      sharpe: 0.8,
      aum: 100,
      source: "licensed-feed",
      attribution: "Licensed feed 2026",
      licenceReference: "agreement-2026",
      asOf: "2026-12-01",
    });
    expect(row.returnNet).toBe(0.06);
    expect((await listPensionSnapshots(owner, wsId)).map((item) => item.fundId)).toEqual([
      "fund-1",
    ]);
    await expect(
      upsertPensionSnapshot(owner, wsId, {
        fundId: "fund-2",
        manager: "M",
        wrapper: "study_fund",
        track: "general",
        periodMonths: 12,
        source: "feed",
        attribution: "attr",
        licenceReference: "",
        asOf: "2026-12-01",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
  });

  it("manages connections, account source bindings and engine preferences", async () => {
    const connection = await createConnection(owner, wsId, {
      provider: "riseup",
      engine: "riseup-api",
      label: "Main",
      authKind: "user_pat",
      scopes: ["budget:read", "balances:read"],
      sourceTier: "core_api",
    });
    expect((await getConnection(owner, wsId, connection.id))?.provider).toBe("riseup");
    expect(
      (await listConnections(owner, otherWsId)).find((row) => row.id === connection.id),
    ).toBeUndefined();

    const account = await owner.get<{ id: string }>(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label)
       VALUES ($1, 'riseup', 'bank', 'main-1', 'Main') RETURNING id::text AS id`,
      [wsId],
    );
    const accountId = Number(account!.id);
    const binding = await bindAccountSource(owner, wsId, {
      accountId,
      connectionId: connection.id,
      externalAccountId: "ext-1",
      source: "riseup",
      primaryTransactionSource: true,
      primaryBalanceSource: true,
    });
    expect(binding.primaryTransactionSource).toBe(true);
    const second = await bindAccountSource(owner, wsId, {
      accountId,
      connectionId: connection.id,
      externalAccountId: "ext-2",
      source: "file",
      primaryTransactionSource: true,
    });
    const sources = await listAccountSources(owner, wsId, accountId);
    expect(sources.find((row) => row.id === binding.id)?.primaryTransactionSource).toBe(false);
    expect(second.primaryTransactionSource).toBe(true);
    const promoted = await setPrimarySource(owner, wsId, accountId, binding.id, "transactions");
    expect(promoted.primaryTransactionSource).toBe(true);
    expect(
      (await listAccountSources(owner, wsId, accountId)).find((row) => row.id === second.id)
        ?.primaryTransactionSource,
    ).toBe(false);

    const pref = await setEnginePreference(owner, wsId, {
      provider: "isracard",
      chosenEngine: "sergienko4-israeli-bank-scrapers",
      fallbackOrder: ["israeli-bank-scrapers"],
      dryRunReference: "preview-1",
    });
    expect((await listEnginePreferences(owner, wsId)).map((row) => row.id)).toContain(pref.id);
    expect(await listEnginePreferences(owner, otherWsId)).toEqual([]);

    await deleteConnection(owner, wsId, connection.id);
    expect(await getConnection(owner, wsId, connection.id)).toBeNull();
    expect((await listAccountSources(owner, wsId, accountId))[0].connectionId).toBeNull();
  });

  it("records restatement conflicts with resolution and undo", async () => {
    const conflict = await createReviewConflict(owner, wsId, {
      kind: "restatement",
      entityType: "transaction",
      entityId: "tx-1",
      sourceA: "riseup",
      sourceB: "isracard",
      payload: { amount: 42.5, previous: 40 },
      reason: "amount_changed",
    });
    expect(conflict.status).toBe("open");
    const open = await listReviewConflicts(owner, wsId, { status: "open" });
    expect(open.map((row) => row.id)).toContain(conflict.id);
    expect(await listReviewConflicts(owner, otherWsId, { status: "open" })).toEqual([]);

    const resolved = await resolveReviewConflict(owner, wsId, conflict.id, "update", {
      amount: 40,
    });
    expect(resolved).toMatchObject({ status: "resolved", resolution: "update" });
    expect(resolved.undo).toEqual({ amount: 40 });
    expect(
      (await listReviewConflicts(owner, wsId, { status: "resolved" })).map((row) => row.id),
    ).toContain(conflict.id);
    const undone = await undoReviewConflict(owner, wsId, conflict.id);
    expect(undone).toMatchObject({ status: "open", resolution: null });
  });

  it("generates and persists evidence-backed recommendations with status updates", async () => {
    await saveMemberFact(owner, wsId, { memberId, key: "events.type", value: ["job_loss"] });
    const items = await upsertRecommendations(owner, wsId, [
      {
        memberId,
        kind: "rights",
        title: "Review Child allowance",
        why: "The facts match an initial check.",
        evidence: [{ kind: "fact", label: "children.count", value: 2 }],
        missingFacts: [],
        estimateMin: 300,
        estimateMax: 400,
        confidence: 0.7,
        nextAction: "Open the rights page.",
        deepLink: "/rights",
        source: "https://www.btl.gov.il/benefits/Pages/default.aspx",
        asOf: "2026-12-23",
        priority: 100,
        dedupeKey: `rights:${memberId}:btl.child_allowance`,
      },
    ]);
    expect(items).toHaveLength(1);
    const stored = await listRecommendations(owner, wsId, { status: "open" });
    expect(stored.map((row) => row.dedupeKey)).toContain(`rights:${memberId}:btl.child_allowance`);
    await expect(
      upsertRecommendations(owner, wsId, [
        {
          memberId,
          kind: "rights",
          title: "No evidence",
          why: "why",
          evidence: [],
          confidence: 0.5,
          nextAction: "act",
          deepLink: "/rights",
          source: "test",
          asOf: "2026-12-23",
          priority: 1,
          dedupeKey: "bad:1",
        },
      ]),
    ).rejects.toMatchObject({ code: "invalid" });
    const snoozed = await setRecommendationStatus(owner, wsId, items[0].id, {
      status: "snoozed",
      snoozedUntil: "2027-01-15T00:00:00.000Z",
    });
    expect(snoozed?.status).toBe("snoozed");
    expect(snoozed?.snoozedUntil).toBeTruthy();
  });

  it("migrates legacy household JSON once and keeps reruns idempotent", async () => {
    const legacy = {
      members: [
        { id: "me-1", name: "Noa", role: "me", birthYear: 1988 },
        { id: "kid-1", name: "Ari", role: "child", birthYear: 2019, allowanceRecipientId: "me-1" },
      ],
      incomeShape: "freelancer",
      moneyStyle: "joint",
      relationshipStatus: "divorced",
      structure: "single_parent",
      aliyahDate: "2024-03-10",
      gentleMode: true,
      gentleSuggestionDismissed: false,
      welcomeDismissed: true,
      events: [{ id: "e1", type: "divorce", date: "2025-01-01" }],
    };
    const first = await migrateLegacyHousehold(owner, wsId, legacy);
    expect(first.membersCreated).toBe(2);
    expect(first.factsStored).toBeGreaterThan(5);
    const second = await migrateLegacyHousehold(owner, wsId, legacy);
    expect(second.membersCreated).toBe(0);
    expect(second.membersMatched).toBe(2);
    const facts = await listMemberFacts(owner, wsId, first.memberIds[0]);
    const byKey = Object.fromEntries(facts.map((row) => [row.factKey, row.value]));
    expect(byKey["household.kind"]).toBe("single_parent");
    expect(byKey["household.transition"]).toBe("divorced");
    expect(byKey["income.kind"]).toBe("self_employed");
    expect(byKey["aliyah.date"]).toBe("2024-03-10");
    expect(byKey["events.type"]).toEqual(["divorce"]);
    expect(byKey["birth_year"]).toBe(1988);
    // Legacy roles never create a forbidden national-id or medical fact.
    expect(
      facts.some((row) => row.factKey.includes("national") || row.factKey.startsWith("medical")),
    ).toBe(false);
  });

  it("enforces row-level security for the limited app role", async () => {
    const app = await testDb.asAppRole();
    await app.query("SELECT set_config('app.current_workspace', $1, false)", [wsId]);
    const ownRows = await app.all<{ id: string }>(
      `SELECT id::text AS id FROM household_members ORDER BY id`,
    );
    expect(ownRows.map((row) => row.id)).toEqual(expect.arrayContaining([String(memberId)]));
    expect(ownRows.some((row) => row.id === String(otherMemberId))).toBe(false);
    await app.query("SELECT set_config('app.current_workspace', $1, false)", [otherWsId]);
    const otherRows = await app.all<{ id: string }>(
      `SELECT id::text AS id FROM household_members ORDER BY id`,
    );
    expect(otherRows.map((row) => row.id)).toEqual([String(otherMemberId)]);
    await app.query("SELECT set_config('app.current_workspace', $1, false)", [wsId]);
    const facts = await app.all<{ fact_key: string }>(`SELECT fact_key FROM member_facts`);
    expect(facts.length).toBeGreaterThan(0);

    const audits = await owner.all<{ action: string }>(
      `SELECT action FROM audit_log WHERE workspace_id = $1 ORDER BY id`,
      [wsId],
    );
    expect(audits.map((row) => row.action)).toEqual(
      expect.arrayContaining([
        "member.create",
        "fact.set",
        "entitlements.replace",
        "connection.create",
        "review_conflict.resolve",
        "recommendation.upsert",
      ]),
    );
  });
});
