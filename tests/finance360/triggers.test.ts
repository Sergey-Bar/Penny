import { describe, expect, it } from "vitest";
import { evaluateTriggers, triggersAreSafe } from "@/server/finance360/triggers";

const context = {
  asOf: "2026-12-23",
  memberId: 1,
  events: ["job_loss", "birth", "unrelated"],
  documents: [
    { id: "d1", type: "payslip", uploadedAt: "2026-12-20" },
    { id: "d2", type: "old", uploadedAt: "2026-10-01" },
  ],
  payslips: [{ period: "2026-11", net: 12000 }],
  entitlements: [{ catalogId: "btl.child_allowance", status: "looks_eligible" }],
  deposits: [],
  policies: [
    { id: "p1", type: "term_life", renewalDate: "2027-01-05", beneficiary: null },
    { id: "p2", type: "home_structure", renewalDate: "2027-05-01" },
  ],
  premiums: [
    { id: "pr1", policyId: null, amount: -350, date: "2026-12-10", description: "Insurance" },
    { id: "pr2", policyId: "p1", amount: -120, date: "2026-12-10" },
  ],
  reserve: { days: 12, lastReportedAt: "2026-10-01" },
  fees: [{ wrapper: "comprehensive_pension", currentFeePct: 0.9, benchmarkFeePct: 0.4 }],
  conflicts: [{ id: "c1", kind: "restatement", status: "open" }],
};

describe("finance360 triggers", () => {
  it("fires every trigger kind with a stable, deduplicated key", () => {
    const first = evaluateTriggers(context);
    const second = evaluateTriggers(context);
    expect(first.map((item) => item.dedupeKey)).toEqual(second.map((item) => item.dedupeKey));
    const keys = first.map((item) => item.dedupeKey ?? "");
    expect(new Set(keys).size).toBe(keys.length);
    for (const prefix of [
      "trigger:event:job_loss",
      "trigger:event:birth",
      "trigger:document:d1",
      "trigger:payslip:2026-11",
      "trigger:missing_deposit:btl.child_allowance:2026-12",
      "trigger:unlinked_premium:pr1",
      "trigger:renewal:p1:2027-01-05",
      "trigger:beneficiary:p1",
      "trigger:reserve:2026-12",
      "trigger:fee:comprehensive_pension:2026-12",
      "trigger:conflict:c1",
    ]) {
      expect(keys, prefix).toContain(prefix);
    }
    // Unknown events and old documents do not fire, linked premiums and policies with beneficiaries do not fire.
    expect(keys).not.toContain("trigger:event:unrelated");
    expect(keys).not.toContain("trigger:document:d2");
    expect(keys).not.toContain("trigger:unlinked_premium:pr2");
    expect(keys).not.toContain("trigger:beneficiary:p2");
    expect(keys).not.toContain("trigger:renewal:p2:2027-05-01");
  });

  it("marks life-event recommendations as safety and keeps evidence complete and non-sensitive", () => {
    const items = evaluateTriggers(context);
    expect(items.find((item) => item.dedupeKey === "trigger:event:job_loss")?.kind).toBe("safety");
    expect(items.find((item) => item.dedupeKey === "trigger:event:birth")?.kind).toBe("document");
    expect(triggersAreSafe(items)).toBe(true);
    for (const item of items) {
      expect(item.evidence.length).toBeGreaterThan(0);
      expect(item.source).toBe("trigger_engine");
      expect(item.nextAction.length).toBeGreaterThan(5);
      expect(item.confidence).toBeGreaterThan(0);
    }
  });

  it("suppresses the missing-deposit trigger once a matching deposit exists", () => {
    const items = evaluateTriggers({
      ...context,
      deposits: [{ catalogId: "btl.child_allowance", amount: 190, date: "2026-12-02" }],
    });
    expect(items.map((item) => item.dedupeKey)).not.toContain(
      "trigger:missing_deposit:btl.child_allowance:2026-12",
    );
  });

  it("does not fire high-fee or conflict triggers below the threshold or when resolved", () => {
    const items = evaluateTriggers({
      asOf: "2026-12-23",
      fees: [{ wrapper: "study_fund", currentFeePct: 0.5, benchmarkFeePct: 0.4 }],
      conflicts: [{ id: "c2", kind: "restatement", status: "resolved" }],
    });
    expect(items).toEqual([]);
  });
});
