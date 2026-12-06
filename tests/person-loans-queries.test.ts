import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-person-loans-"));

let repo: typeof import("@/server/db/queries/person-loans");

beforeAll(async () => {
  const { getDb } = await import("@/server/db");
  getDb();
  repo = await import("@/server/db/queries/person-loans");
});

const input = {
  person: "Dana",
  direction: "lent" as const,
  principal: 10_000,
  currency: "ILS",
  startDate: "2026-01-01",
  note: null,
};

describe("person loan queries", () => {
  it("creates, lists, updates and deletes a loan", () => {
    expect(repo.listPersonLoans(1)).toEqual([]);

    const id = repo.createPersonLoan(1, input);
    expect(repo.listPersonLoans(1)).toMatchObject([
      { id, person: "Dana", principal: 10_000, events: [] },
    ]);

    expect(
      repo.updatePersonLoan(1, id, { ...input, principal: 9_000, note: "no interest" }),
    ).toBe(true);
    expect(repo.listPersonLoans(1)[0]).toMatchObject({ principal: 9_000, note: "no interest" });
    expect(repo.updatePersonLoan(1, 999_999, input)).toBe(false);

    const eventId = repo.addPersonLoanEvent(1, {
      loanId: id,
      date: "2026-02-01",
      amount: 2_500,
      kind: "repayment",
      transactionId: null,
      note: "bank transfer",
    });
    expect(eventId).toBeTypeOf("number");
    expect(
      repo.addPersonLoanEvent(1, {
        loanId: 999_999,
        date: "2026-02-01",
        amount: 100,
        kind: "repayment",
        transactionId: null,
        note: null,
      }),
    ).toBeNull();
    expect(
      repo.addPersonLoanEvent(1, {
        loanId: id,
        date: "2026-02-02",
        amount: 50,
        kind: "repayment",
        transactionId: 999_999,
        note: null,
      }),
    ).toBeNull();

    expect(repo.personLoanSummary(1)).toEqual({ lent: 6_500, borrowed: 0, net: 6_500 });
    expect(repo.listPersonLoans(1)[0].events).toHaveLength(1);

    const savedEventId = eventId as number;
    expect(repo.deletePersonLoanEvent(1, savedEventId)).toBe(true);
    expect(repo.deletePersonLoanEvent(1, savedEventId)).toBe(false);
    expect(repo.deletePersonLoan(1, id)).toBe(true);
    expect(repo.deletePersonLoan(1, id)).toBe(false);
    expect(repo.listPersonLoans(1)).toEqual([]);
  });
});
