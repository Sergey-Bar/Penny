import { describe, expect, it } from "vitest";
import {
  parsePersonLoanEventInput,
  parsePersonLoanInput,
  personLoanBalance,
  personLoanTotals,
  personLoanReminderText,
  type PersonLoan,
} from "@/lib/person-loans";

const event = (amount: number, kind: "repayment" | "forgiveness" = "repayment") => ({
  id: 1,
  loanId: 1,
  date: "2026-02-01",
  amount,
  kind,
  transactionId: null,
  note: null,
});
const loan = (direction: "lent" | "borrowed", events = [event(0)]) =>
  ({
    id: 1,
    person: "Dana",
    direction,
    principal: 10_000,
    currency: "ILS",
    startDate: "2026-01-01",
    note: null,
    events,
  }) satisfies PersonLoan;

describe("person loan balance", () => {
  it("subtracts partial repayments", () => {
    expect(personLoanBalance(loan("lent", [event(2_500), event(1_500)])).outstanding).toBe(6_000);
  });

  it("treats forgiveness like a repayment and never goes negative", () => {
    const balance = personLoanBalance(
      loan("lent", [event(7_000, "repayment"), event(4_000, "forgiveness")]),
    );
    expect(balance.repaid).toBe(7_000);
    expect(balance.forgiven).toBe(4_000);
    expect(balance.outstanding).toBe(0);
    expect(balance.overpaid).toBe(1_000);
  });

  it("separates lent assets from borrowed liabilities", () => {
    expect(personLoanTotals([loan("lent", [event(2_000)]), loan("borrowed", [])])).toEqual({
      lent: 8_000,
      borrowed: 10_000,
      net: -2_000,
    });
  });
});

describe("person loan validation", () => {
  it("parses a valid loan and rejects bad shapes", () => {
    expect(
      parsePersonLoanInput({
        person: "  Dana ",
        direction: "lent",
        principal: 1200.555,
        startDate: "2026-02-03",
        note: " gift ",
      }),
    ).toEqual({
      person: "Dana",
      direction: "lent",
      principal: 1200.56,
      currency: "ILS",
      startDate: "2026-02-03",
      note: "gift",
    });
    expect(parsePersonLoanInput({})).toBe("person is required");
    expect(
      parsePersonLoanInput({
        person: "Dana",
        direction: "gift",
        principal: 1,
        startDate: "2026-01-01",
      }),
    ).toMatch(/direction/);
    expect(
      parsePersonLoanInput({
        person: "Dana",
        direction: "lent",
        principal: 0,
        startDate: "2026-01-01",
      }),
    ).toMatch(/principal/);
    expect(
      parsePersonLoanInput({
        person: "Dana",
        direction: "lent",
        principal: 1,
        startDate: "01/01/2026",
      }),
    ).toMatch(/startDate/);
  });

  it("parses a repayment and rejects bad amounts", () => {
    expect(
      parsePersonLoanEventInput({
        loanId: 1,
        date: "2026-02-01",
        amount: 100,
        kind: "forgiveness",
        transactionId: 9,
      }),
    ).toMatchObject({ loanId: 1, amount: 100, kind: "forgiveness", transactionId: 9 });
    expect(parsePersonLoanEventInput({ loanId: 1 })).toMatch(/date/);
    expect(
      parsePersonLoanEventInput({
        loanId: 1,
        date: "2026-02-01",
        amount: -1,
        kind: "repayment",
      }),
    ).toMatch(/amount/);
    expect(
      parsePersonLoanEventInput({
        loanId: 1,
        date: "2026-02-01",
        amount: 1,
        kind: "gift",
      }),
    ).toMatch(/kind/);
  });
});

describe("person loan reminder", () => {
  it("is polite and never uses collection or legal language", () => {
    const text = personLoanReminderText({ person: "Dana" }, 2500, "en");
    expect(text).toContain("Dana");
    expect(text).toContain("2,500");
    expect(text).toContain("No pressure");
    expect(text.toLowerCase()).not.toMatch(/legal|collect|debt enforcement|court/);
    expect(personLoanReminderText({ person: "???" }, 2500, "he")).toContain("???");
  });
});
