import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let ask: typeof import("@/server/bot/ask");
let pg: TestDatabase;

beforeAll(async () => {
  pg = await createTestDatabase("penny_bot_ask");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Bot', 'bot') ON CONFLICT DO NOTHING",
  );
  const run = await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, 'cash', 'completed', '2026-11-01', '2026-11-01') RETURNING id::int AS id`,
  );
  await pg.owner.query(
    `INSERT INTO transactions (workspace_id, account_number, date, processed_date,
       original_amount, original_currency, charged_amount, charged_currency, description,
       type, status, provider, sync_run_id, dedup_hash, kind, flow_type)
     VALUES (1, 'cash', '2026-11-05', '2026-11-05', -25, 'ILS', -25, 'ILS', 'Supermarket',
             'normal', 'completed', 'cash', $1, 'bot-ask-1', 'expense', 'expense')`,
    [run!.id],
  );
  ask = await import("@/server/bot/ask");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("Telegram questions", () => {
  it("answers a plain question from facts or a calm fallback", async () => {
    const answer = await ask.answerForTelegram(1, "what did I spend this month?");
    expect(typeof answer).toBe("string");
    expect(answer.length).toBeGreaterThan(0);
  });

  it("finds transactions and says when there are none", async () => {
    expect(await ask.findForTelegram(1, "nothing", false)).toContain("לא נמצאו");
    expect(await ask.findForTelegram(1, "Supermarket", false)).toContain("Supermarket");
  });
});
