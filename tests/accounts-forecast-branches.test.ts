import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EXTERNAL_BANK } from "@/lib/balance-forecast";
import { addDays, addMonths, israelToday } from "@/lib/dates";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-accounts-branches-"));

let forecast: typeof import("@/server/insights/accounts-forecast");
let testDb: TestDatabase;
let wsSeq = 0;
let today = "";
let txnSeq = 0;

async function createWorkspace(name: string): Promise<{ workspace: number; run: number }> {
  const ws = await testDb.owner.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id`,
    [name, `${name}-${wsSeq++}`],
  );
  const workspace = Number(ws!.id);
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, 'leumi', $2, 'completed', $3) RETURNING id::text AS id`,
    [workspace, today, addMonths(today, -12)],
  );
  return { workspace, run: Number(run!.id) };
}

async function addBalance(
  workspace: number,
  account: string,
  provider: string,
  balance: number,
): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at, drift)
     VALUES ($1, $2, $3, $4, $5, NULL)`,
    [workspace, provider, account, balance, today],
  );
}

async function addTxn(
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
): Promise<void> {
  const kind = input.kind ?? (input.amount > 0 ? "income" : "expense");
  const flowType =
    kind === "income" ? "income" : kind === "transfer" ? "transfer_internal" : "expense";
  await testDb.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, flow_type)
     VALUES ($1, $2, $3::date, $4::date, $5, 'ILS', $5, 'ILS', $6, 'normal', 'completed', $7, $8, $9, $10, $11)`,
    [
      workspace,
      input.account,
      input.date,
      input.processed ?? input.date,
      input.amount,
      input.description,
      input.provider,
      run,
      `forecast-branch-${txnSeq++}`,
      kind,
      flowType,
    ],
  );
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_accounts_branches");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  forecast = await import("@/server/insights/accounts-forecast");
  today = israelToday();
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("accounts forecast inputs", () => {
  it("adds salary, recurring debits and planned purchases to the bank balance", async () => {
    const { workspace, run } = await createWorkspace("forecast-inputs");
    await addBalance(workspace, "1234", "leumi", 5_000);
    await addTxn(workspace, run, {
      account: "1234",
      provider: "leumi",
      date: addMonths(today, -1),
      amount: 9_000,
      description: "Employer",
      kind: "income",
    });
    for (const month of [-3, -2, -1]) {
      await addTxn(workspace, run, {
        account: "1234",
        provider: "leumi",
        date: addMonths(today, month),
        amount: -80,
        description: "Insurance Co",
      });
    }
    for (const day of [-21, -14, -7]) {
      await addTxn(workspace, run, {
        account: "1234",
        provider: "leumi",
        date: addDays(today, day),
        amount: -30,
        description: "Gym",
      });
    }
    for (const month of [-24, -12, 0]) {
      await addTxn(workspace, run, {
        account: "1234",
        provider: "leumi",
        date: addMonths(today, month),
        amount: -100,
        description: "Domain",
      });
    }
    await testDb.owner.query(
      `INSERT INTO planned_items (workspace_id, description, amount, date, account, account_kind, installments, status)
       VALUES ($1, 'Laptop', 2000, $2::date, '1234', 'bank', 1, 'planned')`,
      [workspace, addDays(today, 10)],
    );

    // A 35-day horizon always crosses the next payday, even when today is the 1st.
    const payload = await forecast.buildAccountsForecast(workspace, today, 35);
    expect(payload).not.toBeNull();
    const income = payload!.events.filter((e) => e.kind === "income");
    expect(income.some((e) => e.account === "1234" && e.amount === 3_000)).toBe(true);
    expect(payload!.events.some((e) => e.kind === "recurring")).toBe(true);
    expect(payload!.events.some((e) => e.kind === "planned" && e.name.includes("Laptop"))).toBe(
      true,
    );
  });

  it("maps a card bill to the bank that pays it and removes it when a transfer paid it today", async () => {
    const { workspace, run } = await createWorkspace("forecast-card-bill");
    await addBalance(workspace, "1234", "leumi", 5_000);
    await addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: today,
      processed: today,
      amount: -300,
      description: "Groceries",
    });
    await addTxn(workspace, run, {
      account: "1234",
      provider: "leumi",
      date: addDays(today, -2),
      amount: -300,
      description: "MAX card payment",
      kind: "transfer",
    });

    const before = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(before!.cardBanks.find((link) => link.card === "9999")).toMatchObject({
      bank: "1234",
      inferred: true,
    });
    expect(before!.events.some((e) => e.kind === "card" && e.card === "9999")).toBe(true);

    await addTxn(workspace, run, {
      account: "1234",
      provider: "leumi",
      date: today,
      amount: -300,
      description: "MAX settlement",
      kind: "transfer",
    });
    const after = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(after!.events.some((e) => e.kind === "card" && e.card === "9999")).toBe(false);
  });

  it("chooses the bank named by each card's brand when two cards are linked", async () => {
    const { workspace, run } = await createWorkspace("forecast-two-cards");
    await addBalance(workspace, "1111", "leumi", 8_000);
    await addBalance(workspace, "2222", "hapoalim", 3_000);
    await addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: addMonths(today, -1),
      amount: -100,
      description: "Groceries",
    });
    await addTxn(workspace, run, {
      account: "8888",
      provider: "isracard",
      date: addMonths(today, -1),
      amount: -80,
      description: "Books",
    });
    await addTxn(workspace, run, {
      account: "1111",
      provider: "leumi",
      date: addDays(today, -10),
      amount: -100,
      description: "MAX card payment",
      kind: "transfer",
    });
    await addTxn(workspace, run, {
      account: "2222",
      provider: "hapoalim",
      date: addDays(today, -10),
      amount: -80,
      description: "ISRACARD settlement",
      kind: "transfer",
    });

    const payload = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(payload!.cardBanks.find((link) => link.card === "9999")?.bank).toBe("1111");
    expect(payload!.cardBanks.find((link) => link.card === "8888")?.bank).toBe("2222");
  });

  it("falls back to the largest bank when one card has no payment history", async () => {
    const { workspace, run } = await createWorkspace("forecast-primary");
    await addBalance(workspace, "1111", "leumi", 500);
    await addBalance(workspace, "2222", "hapoalim", 9_000);
    await addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: addMonths(today, -1),
      amount: -100,
      description: "Groceries",
    });

    const payload = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(payload!.accounts.map((a) => a.account).sort()).toEqual(["1111", "2222"]);
    expect(payload!.cardBanks.find((link) => link.card === "9999")).toMatchObject({
      bank: "2222",
      inferred: true,
    });
  });

  it("uses generic card payments for a lone card and ignores a malformed saved mapping", async () => {
    const { workspace, run } = await createWorkspace("forecast-single-card");
    await addBalance(workspace, "1111", "leumi", 1_000);
    await addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: addMonths(today, -1),
      amount: -100,
      description: "Groceries",
    });
    await addTxn(workspace, run, {
      account: "1111",
      provider: "leumi",
      date: addDays(today, -10),
      amount: -100,
      description: "ISRACARD settlement",
      kind: "transfer",
    });
    await testDb.owner.query(
      `INSERT INTO workspace_settings (workspace_id, key, value)
       VALUES ($1, 'forecast_card_banks', '{not json')
       ON CONFLICT (workspace_id, key) DO UPDATE SET value = excluded.value, updated_at = now()`,
      [workspace],
    );

    const payload = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(payload!.cardBanks.find((link) => link.card === "9999")).toMatchObject({
      bank: "1111",
      inferred: true,
    });
  });
});

describe("card payment source", () => {
  const date = "2026-01-15";
  async function setup() {
    const { workspace, run } = await createWorkspace("payment-source");
    await addBalance(workspace, "1001", "leumi", 5000);
    return {
      workspace,
      bill: (account: string, provider: string, amount: number) =>
        addTxn(workspace, run, { account, provider, date, amount, description: "Example" }),
      payload: async () => (await forecast.buildAccountsForecast(workspace, date, 60))!,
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
    const { workspace, run } = await createWorkspace("series-collision");
    const headers = { "x-workspace-id": String(workspace) };
    const url = "http://localhost/api/insights";
    const read = async () => (await GET(new Request(url, { headers }))).json();
    const project = () => forecast.loadBankInsights(workspace, today, 10);
    for (const provider of ["max", "isracard"]) {
      for (const month of [-2, -1, 0]) {
        const day = addMonths(today, month);
        await addTxn(workspace, run, {
          account: "4455",
          provider,
          date: day,
          processed: addDays(day, provider === "max" ? 2 : 4),
          description: "Fixture subscription",
          amount: -120,
        });
      }
    }
    const { cards, insights } = await project();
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
    expect(await forecast.saveCardBankMapping(workspace, external, EXTERNAL_BANK)).toBe(true);
    const review = (action: string) =>
      POST(
        new Request(url + "/recurring/review", {
          headers,
          method: "POST",
          body: JSON.stringify({ action, merchant: target.merchant, reviewId: target.reviewId }),
        }),
      );
    expect((await review("ignore")).status).toBe(200);
    expect((await project()).insights.series).toHaveLength(0);
    expect(await forecast.saveCardBankMapping(workspace, external, null)).toBe(true);
    expect((await project()).insights.series).toMatchObject([{ account: external }]);
    expect((await review("restore")).status).toBe(200);
    expect((await project()).insights.series).toHaveLength(2);
  });

  it("retains a series decision through external payment and automatic reset", async () => {
    const { setInsightState } = await import("@/server/db/queries/insight-state");
    const { seriesReviewKey } = await import("@/lib/recurring-review");
    const { loadInsights } = await import("@/server/insights/data");
    const { workspace, run } = await createWorkspace("series-payment");
    await addBalance(workspace, "1001", "leumi", 5000);
    for (const offset of [-2, -1, 0]) {
      await addTxn(workspace, run, {
        account: "4455",
        provider: "max",
        date: addMonths(date, offset),
        amount: -120,
        description: "Fixture subscription",
      });
    }
    const projection = () => forecast.loadBankInsights(workspace, date, 10);
    const { cards, insights } = await projection();
    expect(insights.series).toHaveLength(1);
    const id = insights.series[0].reviewId!;
    const save = (bank: string | null) =>
      forecast.saveCardBankMapping(workspace, cards[0].ref, bank);
    expect(await save(EXTERNAL_BANK)).toBe(true);
    expect((await projection()).insights.series).toHaveLength(0);
    expect((await loadInsights(workspace, date)).series[0].reviewId).toBe(id);
    await setInsightState(workspace, seriesReviewKey(id), "dismissed");
    expect(await save(null)).toBe(true);
    expect((await projection()).insights.series).toHaveLength(0);
    expect((await projection()).insights.ignoredSeries[0].reviewId).toBe(id);
    await setInsightState(workspace, seriesReviewKey(id), "seen");
    expect((await projection()).insights.series[0].reviewId).toBe(id);
  });

  it("keeps purchases visible while removing external bills and planned debits, then restores automatic inference", async () => {
    const { computeCashAhead } = await import("@/server/insights/cash-ahead");
    const { workspace, bill, payload, save } = await setup();
    const cash = () => computeCashAhead(workspace, date);
    // A card can have the same number as a connected bank.
    await bill("1001", "max", -330);
    await testDb.owner.query(
      `INSERT INTO planned_items (workspace_id, description, amount, date, account, account_kind, installments, status)
       VALUES ($1, 'Planned', 40, $2, '1001', 'card', 1, 'planned')`,
      [workspace, addDays(date, 1)],
    );
    expect((await cash()).billsDue).toBe(330);
    expect((await payload()).events.some((e) => e.kind === "planned")).toBe(true);
    const { cardRef } = (await payload()).cardBanks[0];
    expect(await save(cardRef, EXTERNAL_BANK)).toBe(true);
    expect((await payload()).cardBanks[0]).toMatchObject({ bank: EXTERNAL_BANK, inferred: false });
    expect((await payload()).events).toHaveLength(0);
    expect((await payload()).total.endBalance).toBe(5000);
    expect(await cash()).toMatchObject({ billsDue: 0, safeToSpend: 5000 });
    const spend = await testDb.owner.get<{ spend: string }>(
      "SELECT spend::text AS spend FROM v_spend_rows WHERE workspace_id = $1",
      [workspace],
    );
    expect(Number(spend?.spend)).toBe(330);
    expect(await save(cardRef, null)).toBe(true);
    expect((await payload()).cardBanks[0].inferred).toBe(true);
    expect((await cash()).billsDue).toBe(330);
  });

  it("keeps equal card numbers separate after a second issuer arrives and applies the settlement once", async () => {
    const { computeCashAhead } = await import("@/server/insights/cash-ahead");
    const { workspace, bill, payload, save, pay } = await setup();
    await bill("4455", "max", -120);
    const first = (await payload()).cardBanks[0].cardRef;
    expect(await save(first, EXTERNAL_BANK)).toBe(true);
    await bill("4455", "isracard", -120);
    const second = (await payload()).cardBanks.find((l) => l.cardRef !== first)!.cardRef;
    expect(await save("4455", "1001")).toBe(false);
    expect(await save(second, "1001")).toBe(true);
    expect(
      (await payload()).events.filter((e) => e.date === date && e.card === second),
    ).toMatchObject([{ amount: -120 }]);
    expect((await computeCashAhead(workspace, date)).billsDue).toBe(120);
    await pay(-120);
    expect((await computeCashAhead(workspace, date)).billsDue).toBe(0);
    expect((await payload()).events.some((e) => e.date === date && e.card === second)).toBe(false);
    expect(await save(first, null)).toBe(true);
    expect((await computeCashAhead(workspace, date)).billsDue).toBe(120);
  });

  it("omits pending and installment projections only for the externally paid issuer", async () => {
    const { workspace, bill, payload, save } = await setup();
    await bill("4455", "max", -35);
    await bill("4455", "max", -50);
    await testDb.owner.query(
      "UPDATE transactions SET status='pending' WHERE workspace_id=$1 AND charged_amount=-35",
      [workspace],
    );
    await testDb.owner.query(
      "UPDATE transactions SET installment_number=1, installment_total=3 WHERE workspace_id=$1 AND charged_amount=-50",
      [workspace],
    );
    const first = (await payload()).cardBanks[0].cardRef;
    await bill("4455", "isracard", -200);
    expect(
      (await payload()).events.some((e) => e.card === first && e.date > date && e.amount < 0),
    ).toBe(true);
    expect(await save(first, EXTERNAL_BANK)).toBe(true);
    expect((await payload()).events.some((e) => e.card === first)).toBe(false);
    expect((await payload()).events.find((e) => e.date === date)?.amount).toBe(-200);
  });

  it("separates shared logins on the same account and rejects stale, private or out-of-workspace choices", async () => {
    const { workspace, bill, payload, save } = await setup();
    const accountRow = await testDb.owner.get<{ id: string }>(
      `INSERT INTO accounts(workspace_id,provider,kind,number,label)
       VALUES($1,'max','card','5678','Synthetic') RETURNING id::text AS id`,
      [workspace],
    );
    const account = Number(accountRow!.id);
    async function add(label: string, amount: number) {
      const loginRow = await testDb.owner.get<{ id: string }>(
        `INSERT INTO bank_credentials(workspace_id,provider,label,credentials_encrypted,iv,auth_tag)
         VALUES ($1,'max',$2,'\\x00'::bytea,'\\x00'::bytea,'\\x00'::bytea) RETURNING id::text AS id`,
        [workspace, label],
      );
      const login = Number(loginRow!.id);
      await bill("5678", "max", amount);
      await testDb.owner.query(
        "UPDATE transactions SET account_id=$1, credential_id=$2 WHERE workspace_id=$3 AND credential_id IS NULL AND account_number='5678'",
        [account, login, workspace],
      );
      return login;
    }
    const first = await add("First fixture", -100);
    await add("Second fixture", -200);
    const links = (await payload()).cardBanks;
    expect(links).toHaveLength(2);
    expect(links[0].cardName).not.toBe(links[1].cardName);
    expect(await (await setup()).save(links[0].cardRef, EXTERNAL_BANK)).toBe(false);
    expect(await save(links[0].cardRef, EXTERNAL_BANK)).toBe(true);
    expect((await payload()).events.filter((e) => e.date === date)).toMatchObject([
      { amount: -200 },
    ]);
    await testDb.owner.query(
      "UPDATE bank_credentials SET credential_visibility='private' WHERE id=$1",
      [first],
    );
    expect(await save(links[0].cardRef, null)).toBe(false);
    expect((await payload()).cardBanks).toMatchObject([
      { cardRef: links[1].cardRef, inferred: true },
    ]);
    await testDb.owner.query(
      "INSERT INTO account_shares(workspace_id,account_id,visibility) VALUES($1,$2,'totals')",
      [workspace, account],
    );
    expect(await save(links[1].cardRef, EXTERNAL_BANK)).toBe(false);
    expect((await payload()).cardBanks).toHaveLength(0);
    expect((await payload()).events).toHaveLength(0);
  });
});
