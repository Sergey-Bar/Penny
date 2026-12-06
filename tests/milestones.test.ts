import { describe, it, expect } from "vitest";
import {
  detectMilestones,
  sortNewestFirst,
  type Milestone,
  type MilestoneInput,
} from "@/lib/milestones";

function input(overrides: Partial<MilestoneInput> = {}): MilestoneInput {
  return {
    history: [],
    liabilities: [],
    goals: [],
    months: [],
    cashReserve: 0,
    monthlyExpenses: 0,
    ...overrides,
  };
}

describe("milestones ordering", () => {
  it("orders two crossings in the same year newest first", () => {
    const milestones = detectMilestones(
      input({
        history: [
          { date: "2025-01-15", netWorth: 4_000 },
          { date: "2025-03-10", netWorth: 12_000 },
          { date: "2025-11-20", netWorth: 55_000 },
        ],
      }),
    );
    expect(milestones).toEqual([
      { kind: "netWorth", amount: 10_000, date: "2025-03-10" },
      { kind: "netWorth", amount: 50_000, date: "2025-11-20" },
    ]);
    expect(sortNewestFirst(milestones)).toEqual([
      { kind: "netWorth", amount: 50_000, date: "2025-11-20" },
      { kind: "netWorth", amount: 10_000, date: "2025-03-10" },
    ]);
  });

  it("gives the same milestones when the history arrives out of order", () => {
    const shuffled = input({
      history: [
        { date: "2025-11-20", netWorth: 55_000 },
        { date: "2025-01-15", netWorth: 4_000 },
        { date: "2025-03-10", netWorth: 12_000 },
      ],
    });
    expect(detectMilestones(shuffled)).toEqual([
      { kind: "netWorth", amount: 10_000, date: "2025-03-10" },
      { kind: "netWorth", amount: 50_000, date: "2025-11-20" },
    ]);
  });

  it("treats a negative amount as below the line, not as a milestone", () => {
    const milestones = detectMilestones(
      input({
        history: [
          { date: "2025-02-01", netWorth: -5_000 },
          { date: "2025-06-01", netWorth: 3_000 },
          { date: "2025-09-01", netWorth: 10_500 },
        ],
        months: [
          { month: "2025-04", income: 10_000, kept: -2_000 },
          { month: "2025-05", income: 10_000, kept: 2_500 },
        ],
      }),
    );
    expect(milestones).toEqual([
      { kind: "netWorth", amount: 10_000, date: "2025-09-01" },
      { kind: "savingsRate", month: "2025-05", rate: 0.25, date: "2025-05-01" },
    ]);
  });

  it("does not celebrate a line the history never crossed from below", () => {
    const milestones = detectMilestones(
      input({
        history: [
          { date: "2025-01-01", netWorth: 60_000 },
          { date: "2025-06-01", netWorth: 80_000 },
        ],
      }),
    );
    expect(milestones).toEqual([]);
  });

  it("keeps a past event behind newer ones and undated milestones on top", () => {
    const milestones = detectMilestones(
      input({
        history: [
          { date: "2025-01-15", netWorth: 4_000 },
          { date: "2025-03-10", netWorth: 12_000 },
        ],
        liabilities: [{ name: "Old loan", value: 0, updatedAt: "2023-05-01" }],
        goals: [{ name: "Trip", targetAmount: 5_000, savedAmount: 5_000 }],
      }),
    );
    expect(sortNewestFirst(milestones)).toEqual([
      { kind: "goalReached", name: "Trip", date: null },
      { kind: "netWorth", amount: 10_000, date: "2025-03-10" },
      { kind: "debtPaid", name: "Old loan", date: "2023-05-01" },
    ]);
  });

  it("is deterministic: repeated runs and reversed input agree", () => {
    const i = input({
      history: [
        { date: "2025-01-15", netWorth: 4_000 },
        { date: "2025-03-10", netWorth: 12_000 },
        { date: "2025-11-20", netWorth: 55_000 },
      ],
    });
    const first = detectMilestones(i);
    expect(detectMilestones(i)).toEqual(first);
    const reversed: Milestone[] = [...first].reverse();
    expect(sortNewestFirst(reversed)).toEqual(sortNewestFirst(first));
  });

  it("does not mutate its input", () => {
    const i = input({
      history: [
        { date: "2025-11-20", netWorth: 55_000 },
        { date: "2025-01-15", netWorth: 4_000 },
        { date: "2025-03-10", netWorth: 12_000 },
      ],
      months: [
        { month: "2025-05", income: 10_000, kept: 2_500 },
        { month: "2025-04", income: 10_000, kept: 1_000 },
      ],
    });
    const before = JSON.stringify(i);
    const milestones = detectMilestones(i);
    const orderBefore = milestones.map((m) => m.kind);
    sortNewestFirst(milestones);
    expect(JSON.stringify(i)).toBe(before);
    expect(milestones.map((m) => m.kind)).toEqual(orderBefore);
  });
});
