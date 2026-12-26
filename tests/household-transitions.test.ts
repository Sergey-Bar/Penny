import { describe, expect, it } from "vitest";
import {
  canManage,
  effectiveVisibility,
  householdTotal,
  managedPeriodReport,
  planSeparation,
  poaReminder,
  resourceBalance,
  setConsent,
  visibleToMember,
  type HouseholdItem,
  type ManagedPerson,
} from "@/lib/household-transitions";

const item = (over: Partial<HouseholdItem>): HouseholdItem => ({
  id: "i1",
  kind: "account",
  name: "Account",
  ownerMemberId: "dana",
  value: 1_000,
  ...over,
});

describe("per-member visibility and consent", () => {
  const items = [
    item({ id: "own", ownerMemberId: "dana", value: 10 }),
    item({ id: "private", ownerMemberId: "dana", visibility: "private", value: 20 }),
    item({ id: "shared", ownerMemberId: "shared", value: 30 }),
    item({ id: "totals", ownerMemberId: "dan", visibility: "totals", value: 40 }),
    item({ id: "dan-private", ownerMemberId: "dan", value: 50 }),
  ];

  it("hides another member's private row and keeps only the totals of a totals-only row", () => {
    const dana = visibleToMember(items, "dana");
    expect(dana.map((row) => row.id)).toEqual(["own", "private", "shared", "totals"]);
    expect(dana.find((row) => row.id === "totals")?.totalsOnly).toBe(true);
    expect(dana.find((row) => row.id === "shared")?.totalsOnly).toBe(false);
  });

  it("includes shared and totals-only values in the household total", () => {
    expect(householdTotal(items, "dana")).toMatchObject({
      total: 100,
      visible: 4,
      privateHidden: 1,
    });
    expect(householdTotal(items, "dan").total).toBe(120);
  });

  it("lets an owner withdraw consent and records the audit", () => {
    expect(effectiveVisibility(items[2], "dan")).toBe("shared");
    const change = setConsent({
      memberId: "dana",
      itemId: "shared",
      from: "shared",
      to: "totals",
      at: "2026-12-08T10:00:00Z",
    });
    expect(change.consent).toMatchObject({ visibility: "totals", memberId: "dana" });
    expect(change.audit).toMatchObject({ from: "shared", to: "totals" });
    expect(visibleToMember([items[2]], "dana", [change.consent])[0]).toMatchObject({
      totalsOnly: true,
    });
  });
});

describe("separation dry run", () => {
  it("moves the leaving member's rows, copies shared rows at 50% and reconciles", () => {
    const plan = planSeparation({
      leavingMemberId: "dana",
      items: [
        item({ id: "a", ownerMemberId: "dana", value: 100 }),
        item({ id: "b", ownerMemberId: "shared", value: 200 }),
        item({ id: "c", ownerMemberId: "dan", value: 300 }),
      ],
    });
    expect(plan.moves.map((row) => row.id)).toEqual(["a"]);
    expect(plan.copies.map((row) => row.id)).toEqual(["b"]);
    expect(plan.stays.map((row) => row.id).sort()).toEqual(["b", "c"]);
    expect(plan.moveTotal).toBe(200);
    expect(plan.stayTotal).toBe(400);
    expect(plan.reconciliation).toBe(0);
    expect(plan.warnings[0]).toContain("50%");
  });

  it("keeps a dated resource snapshot, with no-data rows counted", () => {
    const balance = resourceBalance([
      { id: "a", name: "Cash", value: 100, asOf: "2026-12-01", kind: "asset" },
      { id: "b", name: "Pension", value: null, asOf: null, kind: "asset" },
    ]);
    expect(balance.known).toBe(100);
    expect(balance.missing).toBe(1);
    expect(balance.asOf).toBe("2026-12-01");
    expect(balance.rows[1].known).toBe(false);
  });
});

describe("managed person and power of attorney", () => {
  const person: ManagedPerson = {
    id: "parent",
    name: "Parent",
    guardianName: "Dana",
    role: "guardian",
    poaDate: "2026-01-01",
    poaStatus: "active",
    accounts: [{ id: "a", name: "Bank", balance: 10_000 }],
    benefits: [{ id: "b", name: "Old-age pension", monthly: 1_838 }],
    careCosts: [{ id: "c", name: "Aide", monthly: 2_000 }],
    reviewDate: "2026-12-20",
  };

  it("keeps the guardian role distinct from viewer and editor", () => {
    expect(canManage("guardian", "manage")).toBe(true);
    expect(canManage("guardian", "export")).toBe(true);
    expect(canManage("editor", "edit")).toBe(true);
    expect(canManage("editor", "export")).toBe(false);
    expect(canManage("viewer", "edit")).toBe(false);
    expect(canManage("viewer", "read")).toBe(true);
  });

  it("exports a period report with income, expenses and balances as CSV", () => {
    const report = managedPeriodReport({
      person,
      from: "2026-01-01",
      to: "2026-01-31",
      openingBalance: 5_000,
      entries: [
        { date: "2026-01-05", description: "Pension, January", amount: 1_838 },
        { date: "2026-01-10", description: "Aide", amount: -2_000 },
        { date: "2026-02-01", description: "February", amount: 1_838 },
      ],
    });
    expect(report.income).toBe(1_838);
    expect(report.expenses).toBe(2_000);
    expect(report.closingBalance).toBe(4_838);
    expect(report.entries).toHaveLength(2);
    expect(report.csv).toContain('"Pension, January"');
    expect(report.csv).toContain("summary,closing,4838");

    const dangerous = managedPeriodReport({
      person,
      from: "2026-01-01",
      to: "2026-01-31",
      openingBalance: 0,
      entries: [{ date: "2026-01-05", description: '=HYPERLINK("https://evil")', amount: 10 }],
    });
    expect(dangerous.csv).toContain('"\'=HYPERLINK(""https://evil"")"');
    const spaced = managedPeriodReport({
      person,
      from: "2026-01-01",
      to: "2026-01-31",
      openingBalance: 0,
      entries: [{ date: "2026-01-05", description: " =1+1", amount: 10 }],
    });
    expect(spaced.csv).toContain('"\' =1+1"');
  });

  it("reminds before activation and when the review is close", () => {
    expect(poaReminder({ ...person, poaStatus: "pending" }, "2026-12-08")).toEqual({
      due: true,
      reason: "pending",
      daysLeft: null,
    });
    expect(poaReminder(person, "2026-12-08")).toMatchObject({ due: true, reason: "review" });
    expect(poaReminder({ ...person, reviewDate: "2027-06-01" }, "2026-12-08")).toMatchObject({
      due: false,
    });
    expect(poaReminder({ ...person, poaStatus: "expired" }, "2026-12-08")).toMatchObject({
      due: true,
      reason: "expired",
    });
  });
});
