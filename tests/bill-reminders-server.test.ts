import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setWorkspaceSetting } from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
const ws = 1;

beforeAll(async () => {
  pg = await createTestDatabase("penny_bills");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Bills', 'bills')", [
    ws,
  ]);
  const add = (name: string, amount: number, nextDate: string, cadence: string, status: string) =>
    pg.owner.query(
      `INSERT INTO commitments (workspace_id, name, amount, next_date, cadence, source, status)
       VALUES ($1, $2, $3, $4::date, $5, 'bank', $6)`,
      [ws, name, amount, nextDate, cadence, status],
    );
  await add("שכר דירה", 5200, "2026-01-31", "monthly", "active"); // month-end: Feb 28
  await add("ביטוח רכב", 3100, "2026-03-02", "yearly", "active");
  await add("חדר כושר", 250, "2026-02-27", "monthly", "cancelled");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("bill reminders from stored commitments", () => {
  it("clamps a 31st to the end of February and crosses into March", async () => {
    const { billReminders } = await import("@/server/insights/bill-reminders");
    const due = (await billReminders(ws, "2026-02-27")).map((b) => [
      b.name,
      b.date,
      b.daysLeft,
      b.amount,
    ]);
    expect(due).toEqual([["שכר דירה", "2026-02-28", 1, 5200]]);
    await setWorkspaceSetting(pg.owner, String(ws), "bill_reminder_days", "3");
    expect((await billReminders(ws, "2026-02-27")).map((b) => b.date)).toEqual([
      "2026-02-28",
      "2026-03-02",
    ]);
  });

  it("keeps one key per occurrence from day to day, so it is reminded once", async () => {
    const { billReminders } = await import("@/server/insights/bill-reminders");
    const { pendingToSend } = await import("@/lib/bill-reminders");
    const first = pendingToSend(await billReminders(ws, "2026-02-27"), []);
    const next = pendingToSend(await billReminders(ws, "2026-02-28"), first.keep);
    expect(first.send).toHaveLength(2);
    expect(next.send).toEqual([]);
  });

  it("is silent when turned off, and ignores a garbage setting", async () => {
    const { billReminders } = await import("@/server/insights/bill-reminders");
    await setWorkspaceSetting(pg.owner, String(ws), "bill_reminder_days", "0");
    expect(await billReminders(ws, "2026-02-27")).toEqual([]);
    await setWorkspaceSetting(pg.owner, String(ws), "bill_reminder_days", "999");
    expect((await billReminders(ws, "2026-02-27")).map((b) => b.date)).toEqual(["2026-02-28"]); // default 2
  });
});
