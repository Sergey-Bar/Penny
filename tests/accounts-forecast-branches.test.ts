import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { EXTERNAL_BANK } from "@/lib/balance-forecast";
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

describe("card payment source", () => {
  const date = "2026-01-15";
  function setup() {
    const { workspace, run } = createWorkspace("payment-source");
    addBalance(workspace, "1001", "leumi", 5000);
    return {
      workspace,
      bill: (account: string, provider: string, amount: number) =>
        addTxn(workspace, run, { account, provider, date, amount, description: "Example" }),
      payload: () => forecast.buildAccountsForecast(workspace, date, 60)!,
      save: (card: string, bank: string | null) =>
        forecast.saveCardBankMapping(workspace, card, bank),
      pay: (amount: number) =>
        addTxn(workspace, run, {
          account: "1001",
          provider: "leumi",
          date,
          amount,
          kind: "transfer",
          description: "MAX settlement",
        }),
    };
  }

  it("reviews identical subscriptions on two issuers independently across payment changes", async () => {
    const { GET } = await import("@/app/api/insights/route");
    const { POST } = await import("@/app/api/insights/recurring/review/route");
    const { workspace, run } = createWorkspace("series-collision");
    const headers = { "x-workspace-id": String(workspace) };
    const url = "http://localhost/api/insights";
    const read = async () => (await GET(new Request(url, { headers }))).json();
    const project = () => forecast.loadBankInsights(workspace, today, 10);
    for (const provider of ["max", "isracard"]) {
      for (const month of [-2, -1, 0]) {
        const date = addMonths(today, month);
        addTxn(workspace, run, {
          account: "4455",
          provider,
          date,
          processed: addDays(date, provider === "max" ? 2 : 4),
          description: "Fixture subscription",
          amount: -120,
        });
      }
    }
    const { cards, insights } = project();
    const external = cards.find((c) => c.provider === "max")!.ref;
    const target = insights.series.find((s) => s.account !== external)!;
    expect((await read()).series).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ account: "4455", provider: "max", billingLagDays: 2 }),
        expect.objectContaining({
          account: "4455",
          provider: "isracard",
          billingLagDays: 4,
          reviewId: target.reviewId,
        }),
      ]),
    );
    expect(forecast.saveCardBankMapping(workspace, external, EXTERNAL_BANK)).toBe(true);
    const review = (action: string) =>
      POST(
        new Request(url + "/recurring/review", {
          headers,
          method: "POST",
          body: JSON.stringify({ action, merchant: target.merchant, reviewId: target.reviewId }),
        }),
      );
    expect((await review("ignore")).status).toBe(200);
    expect(project().insights.series).toHaveLength(0);
    expect(forecast.saveCardBankMapping(workspace, external, null)).toBe(true);
    expect(project().insights.series).toMatchObject([{ account: external }]);
    expect((await review("restore")).status).toBe(200);
    expect(project().insights.series).toHaveLength(2);
  });

  it("retains a series decision through external payment and automatic reset", async () => {
    const { setInsightState } = await import("@/server/db/queries/insight-state");
    const { seriesReviewKey } = await import("@/lib/recurring-review");
    const { loadInsights } = await import("@/server/insights/data");
    const { workspace, run } = createWorkspace("series-payment");
    addBalance(workspace, "1001", "leumi", 5000);
    for (const offset of [-2, -1, 0]) {
      addTxn(workspace, run, {
        account: "4455",
        provider: "max",
        date: addMonths(date, offset),
        amount: -120,
        description: "Fixture subscription",
      });
    }
    const projection = () => forecast.loadBankInsights(workspace, date, 10);
    const { cards, insights } = projection();
    expect(insights.series).toHaveLength(1);
    const id = insights.series[0].reviewId!;
    const save = (bank: string | null) =>
      forecast.saveCardBankMapping(workspace, cards[0].ref, bank);
    expect(save(EXTERNAL_BANK)).toBe(true);
    expect(projection().insights.series).toHaveLength(0);
    expect(loadInsights(workspace, date).series[0].reviewId).toBe(id);
    setInsightState(workspace, seriesReviewKey(id), "dismissed");
    expect(save(null)).toBe(true);
    expect(projection().insights.series).toHaveLength(0);
    expect(projection().insights.ignoredSeries[0].reviewId).toBe(id);
    setInsightState(workspace, seriesReviewKey(id), "seen");
    expect(projection().insights.series[0].reviewId).toBe(id);
  });

  it("keeps purchases visible while removing external bills and planned debits, then restores automatic inference", async () => {
    const { computeCashAhead } = await import("@/server/insights/cash-ahead");
    const { workspace, bill, payload, save } = setup();
    const cash = () => computeCashAhead(workspace, date);
    // A card can have the same number as a connected bank.
    bill("1001", "max", -330);
    db.prepare(
      `INSERT INTO planned_items (workspace_id, description, amount, date, account, account_kind, installments, status)
      VALUES (?, 'Planned', 40, ?, '1001', 'card', 1, 'planned')`,
    ).run(workspace, addDays(date, 1));
    expect(cash().billsDue).toBe(330);
    expect(payload().events.some((e) => e.kind === "planned")).toBe(true);
    const { cardRef } = payload().cardBanks[0];
    expect(save(cardRef, EXTERNAL_BANK)).toBe(true);
    expect(payload().cardBanks[0]).toMatchObject({ bank: EXTERNAL_BANK, inferred: false });
    expect(payload().events).toHaveLength(0);
    expect(payload().total.endBalance).toBe(5000);
    expect(cash()).toMatchObject({ billsDue: 0, safeToSpend: 5000 });
    expect(
      db.prepare("SELECT spend FROM v_spend_rows WHERE workspace_id = ?").get(workspace),
    ).toEqual({ spend: 330 });
    expect(save(cardRef, null)).toBe(true);
    expect(payload().cardBanks[0].inferred).toBe(true);
    expect(cash().billsDue).toBe(330);
  });

  it("keeps equal card numbers separate after a second issuer arrives and applies the settlement once", async () => {
    const { computeCashAhead } = await import("@/server/insights/cash-ahead");
    const { workspace, bill, payload, save, pay } = setup();
    bill("4455", "max", -120);
    const first = payload().cardBanks[0].cardRef;
    expect(save(first, EXTERNAL_BANK)).toBe(true);
    bill("4455", "isracard", -120);
    const second = payload().cardBanks.find((l) => l.cardRef !== first)!.cardRef;
    expect(save("4455", "1001")).toBe(false);
    expect(save(second, "1001")).toBe(true);
    expect(payload().events.filter((e) => e.date === date)).toMatchObject([
      { card: second, amount: -120 },
    ]);
    expect(computeCashAhead(workspace, date).billsDue).toBe(120);
    pay(-120);
    expect(computeCashAhead(workspace, date).billsDue).toBe(0);
    expect(payload().events.some((e) => e.date === date)).toBe(false);
    expect(save(first, null)).toBe(true);
    expect(computeCashAhead(workspace, date).billsDue).toBe(120);
  });

  it("omits pending and installment projections only for the externally paid issuer", () => {
    const { workspace, bill, payload, save } = setup();
    bill("4455", "max", -35);
    bill("4455", "max", -50);
    db.prepare(
      "UPDATE transactions SET status='pending' WHERE workspace_id=? AND charged_amount=-35",
    ).run(workspace);
    db.prepare(
      "UPDATE transactions SET installment_number=1, installment_total=3 WHERE workspace_id=? AND charged_amount=-50",
    ).run(workspace);
    const first = payload().cardBanks[0].cardRef;
    bill("4455", "isracard", -200);
    expect(payload().events.some((e) => e.card === first && e.date > date && e.amount < 0)).toBe(
      true,
    );
    expect(save(first, EXTERNAL_BANK)).toBe(true);
    expect(payload().events.some((e) => e.card === first)).toBe(false);
    expect(payload().events.find((e) => e.date === date)?.amount).toBe(-200);
  });

  it("separates shared logins on the same account and rejects stale, private or out-of-workspace choices", () => {
    const { workspace, bill, payload, save } = setup();
    const account = db
      .prepare(
        "INSERT INTO accounts(workspace_id,provider,kind,number,label) VALUES(?,'max','card','5678','Synthetic')",
      )
      .run(workspace).lastInsertRowid;
    function add(label: string, amount: number) {
      const login = db
        .prepare(
          "INSERT INTO bank_credentials(workspace_id,provider,label,credentials_encrypted,iv,auth_tag) VALUES (?,'max',?,x'00',x'00',x'00')",
        )
        .run(workspace, label).lastInsertRowid;
      bill("5678", "max", amount);
      db.prepare(
        "UPDATE transactions SET account_id=?, credential_id=? WHERE workspace_id=? AND credential_id IS NULL",
      ).run(account, login, workspace);
      return login;
    }
    const first = add("First fixture", -100);
    add("Second fixture", -200);
    const links = payload().cardBanks;
    expect(links).toHaveLength(2);
    expect(links[0].cardName).not.toBe(links[1].cardName);
    expect(setup().save(links[0].cardRef, EXTERNAL_BANK)).toBe(false);
    expect(save(links[0].cardRef, EXTERNAL_BANK)).toBe(true);
    expect(payload().events.filter((e) => e.date === date)).toMatchObject([{ amount: -200 }]);
    db.prepare("UPDATE bank_credentials SET credential_visibility='private' WHERE id=?").run(first);
    expect(save(links[0].cardRef, null)).toBe(false);
    expect(payload().cardBanks).toMatchObject([{ cardRef: links[1].cardRef, inferred: true }]);
    db.prepare(
      "INSERT INTO account_shares(workspace_id,account_id,visibility) VALUES(?,?,'totals')",
    ).run(workspace, account);
    expect(save(links[1].cardRef, EXTERNAL_BANK)).toBe(false);
    expect(payload().cardBanks).toHaveLength(0);
    expect(payload().events).toHaveLength(0);
  });
});
