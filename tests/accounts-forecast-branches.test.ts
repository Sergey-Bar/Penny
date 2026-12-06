import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { addDays, addMonths, israelToday } from "@/lib/dates";

// L3: the 90-day account forecast has several inputs (salary, recurring bank debits, card bills,
// planned purchases) and a card-to-bank inference. The existing test covers saved links; these
// cases drive each input and the inference paths that have no transfer history yet.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-accounts-branches-"));

let db: Database.Database;
let forecast: typeof import("@/server/insights/accounts-forecast");
let settings: typeof import("@/server/db/queries/settings");
let wsSeq = 0;
let today = "";

function createWorkspace(name: string): { workspace: number; run: number } {
  const workspace = Number(
    db.prepare("INSERT INTO workspaces (name, slug) VALUES (?, ?)").run(name, `${name}-${wsSeq++}`)
      .lastInsertRowid,
  );
  const run = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', ?, 'completed', ?)`,
      )
      .run(workspace, today, addMonths(today, -12)).lastInsertRowid,
  );
  return { workspace, run };
}

function addBalance(workspace: number, account: string, provider: string, balance: number): void {
  db.prepare(
    `INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at, drift)
     VALUES (?, ?, ?, ?, ?, NULL)`,
  ).run(workspace, provider, account, balance, today);
}

let txnSeq = 0;
function addTxn(
  workspace: number,
  run: number,
  input: {
    account: string;
    provider: string;
    date: string;
    amount: number;
    description: string;
    kind?: "expense" | "income" | "transfer";
    processed?: string;
  },
): void {
  db.prepare(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind)
     VALUES (?, ?, ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', ?, ?, ?, ?)`,
  ).run(
    workspace,
    input.account,
    input.date,
    input.processed ?? input.date,
    input.amount,
    input.amount,
    input.description,
    input.provider,
    run,
    `forecast-branch-${txnSeq++}`,
    input.kind ?? (input.amount > 0 ? "income" : "expense"),
  );
}

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  forecast = await import("@/server/insights/accounts-forecast");
  settings = await import("@/server/db/queries/settings");
  today = israelToday();
});

describe("accounts forecast inputs", () => {
  it("adds salary, recurring debits and planned purchases to the bank balance", () => {
    const { workspace, run } = createWorkspace("forecast-inputs");
    addBalance(workspace, "1234", "leumi", 5_000);
    addTxn(workspace, run, {
      account: "1234",
      provider: "leumi",
      date: addMonths(today, -1),
      amount: 9_000,
      description: "Employer",
      kind: "income",
    });
    for (const month of [-3, -2, -1]) {
      addTxn(workspace, run, {
        account: "1234",
        provider: "leumi",
        date: addMonths(today, month),
        amount: -80,
        description: "Insurance Co",
      });
    }
    for (const day of [-21, -14, -7]) {
      addTxn(workspace, run, {
        account: "1234",
        provider: "leumi",
        date: addDays(today, day),
        amount: -30,
        description: "Gym",
      });
    }
    for (const month of [-24, -12, 0]) {
      addTxn(workspace, run, {
        account: "1234",
        provider: "leumi",
        date: addMonths(today, month),
        amount: -100,
        description: "Domain",
      });
    }
    db.prepare(
      `INSERT INTO planned_items (workspace_id, description, amount, date, account, account_kind, installments, status)
       VALUES (?, 'Laptop', 2000, ?, '1234', 'bank', 1, 'planned')`,
    ).run(workspace, addDays(today, 10));

    const payload = forecast.buildAccountsForecast(workspace, today, 30)!;
    expect(payload).not.toBeNull();
    const income = payload.events.filter((e) => e.kind === "income");
    expect(income.some((e) => e.account === "1234" && e.amount === 3_000)).toBe(true);
    expect(payload.events.some((e) => e.kind === "recurring")).toBe(true);
    expect(payload.events.some((e) => e.kind === "planned" && e.name.includes("Laptop"))).toBe(
      true,
    );
  });

  it("maps a card bill to the bank that pays it and removes it when a transfer paid it today", () => {
    const { workspace, run } = createWorkspace("forecast-card-bill");
    addBalance(workspace, "1234", "leumi", 5_000);
    addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: today,
      processed: today,
      amount: -300,
      description: "Groceries",
    });
    addTxn(workspace, run, {
      account: "1234",
      provider: "leumi",
      date: addDays(today, -2),
      amount: -300,
      description: "MAX card payment",
      kind: "transfer",
    });

    const before = forecast.buildAccountsForecast(workspace, today, 30)!;
    expect(before.cardBanks.find((link) => link.card === "9999")).toMatchObject({
      bank: "1234",
      inferred: true,
    });
    expect(before.events.some((e) => e.kind === "card" && e.card === "9999")).toBe(true);

    addTxn(workspace, run, {
      account: "1234",
      provider: "leumi",
      date: today,
      amount: -300,
      description: "MAX settlement",
      kind: "transfer",
    });
    const after = forecast.buildAccountsForecast(workspace, today, 30)!;
    expect(after.events.some((e) => e.kind === "card" && e.card === "9999")).toBe(false);
  });

  it("chooses the bank named by each card's brand when two cards are linked", () => {
    const { workspace, run } = createWorkspace("forecast-two-cards");
    addBalance(workspace, "1111", "leumi", 8_000);
    addBalance(workspace, "2222", "hapoalim", 3_000);
    addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: addMonths(today, -1),
      amount: -100,
      description: "Groceries",
    });
    addTxn(workspace, run, {
      account: "8888",
      provider: "isracard",
      date: addMonths(today, -1),
      amount: -80,
      description: "Books",
    });
    addTxn(workspace, run, {
      account: "1111",
      provider: "leumi",
      date: addDays(today, -10),
      amount: -100,
      description: "MAX card payment",
      kind: "transfer",
    });
    addTxn(workspace, run, {
      account: "2222",
      provider: "hapoalim",
      date: addDays(today, -10),
      amount: -80,
      description: "ISRACARD settlement",
      kind: "transfer",
    });

    const payload = forecast.buildAccountsForecast(workspace, today, 30)!;
    expect(payload.cardBanks.find((link) => link.card === "9999")?.bank).toBe("1111");
    expect(payload.cardBanks.find((link) => link.card === "8888")?.bank).toBe("2222");
  });

  it("falls back to the largest bank when one card has no payment history", () => {
    const { workspace, run } = createWorkspace("forecast-primary");
    addBalance(workspace, "1111", "leumi", 500);
    addBalance(workspace, "2222", "hapoalim", 9_000);
    addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: addMonths(today, -1),
      amount: -100,
      description: "Groceries",
    });

    const payload = forecast.buildAccountsForecast(workspace, today, 30)!;
    expect(payload.accounts.map((a) => a.account).sort()).toEqual(["1111", "2222"]);
    expect(payload.cardBanks.find((link) => link.card === "9999")).toMatchObject({
      bank: "2222",
      inferred: true,
    });
  });

  it("uses generic card payments for a lone card and ignores a malformed saved mapping", () => {
    const { workspace, run } = createWorkspace("forecast-single-card");
    addBalance(workspace, "1111", "leumi", 1_000);
    addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: addMonths(today, -1),
      amount: -100,
      description: "Groceries",
    });
    addTxn(workspace, run, {
      account: "1111",
      provider: "leumi",
      date: addDays(today, -10),
      amount: -100,
      description: "ISRACARD settlement",
      kind: "transfer",
    });
    settings.setWorkspaceSetting(workspace, "forecast_card_banks", "{not json");

    const payload = forecast.buildAccountsForecast(workspace, today, 30)!;
    expect(payload.cardBanks.find((link) => link.card === "9999")).toMatchObject({
      bank: "1111",
      inferred: true,
    });
  });
});
