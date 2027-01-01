import { afterAll, beforeAll, it, expect, vi } from "vitest";
import { closeV3Databases, requireV3Database } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { GET } from "@/app/api/insights/route";
import { POST } from "@/app/api/insights/recurring/review/route";
import { POST as suggest } from "@/app/api/suggestions/route";
import { createManualRecurring } from "@/server/insights/manual-recurring";
import { detectRecurring } from "@/server/insights/recurring";
import { setAccountShare } from "@/server/db/queries/account-shares";
import { setInsightState } from "@/server/db/queries/insight-state";
import { recurringReviewKey, seriesReviewKey } from "@/lib/recurring-review";

const viewer = vi.hoisted(() => ({ id: 0, isAdmin: false }));
vi.mock("@/server/lib/user-access", () => ({
  accessEnabled: () => true,
  currentUser: () => viewer,
  membership: () => true,
}));
vi.mock("@/server/lib/date-utils", async (original) => ({
  ...(await original<typeof import("@/server/lib/date-utils")>()),
  israelToday: () => "2026-03-05",
}));

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_recurring_actions");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

it("scopes recurring decisions by detection, workspace and current visible rows", async () => {
  const db = testDb.owner;
  const wsRow = await db.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Recurring', 'recurring') RETURNING id::text AS id",
  );
  const ws = Number(wsRow!.id);
  const otherRow = await db.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Other', 'other') RETURNING id::text AS id",
  );
  const other = Number(otherRow!.id);
  const member = async (name: string) => {
    const user = await db.get<{ id: string }>(
      "INSERT INTO app_users (name, username, password_hash) VALUES ($1, $1, 'x') RETURNING id::text AS id",
      [name],
    );
    const id = Number(user!.id);
    await db.query(
      "INSERT INTO workspace_member_links (user_id, workspace_id, member_id) VALUES ($1, $2, $3)",
      [id, ws, name],
    );
    return id;
  };
  const owner = await member("owner");
  const peer = await member("peer");
  viewer.id = peer;
  const accountId = Number(
    (await db.get<{ id: string }>(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label)
         VALUES ($1, 'max', 'card', 'A', 'A') RETURNING id::text AS id`,
      [ws],
    ))!.id,
  );
  const run = Number(
    (await db.get<{ id: string }>(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES ($1, 'max', '2026-01-01', 'completed', '2026-01-01') RETURNING id::text AS id`,
      [ws],
    ))!.id,
  );
  let sequence = 0;
  for (const [account, amount] of [
    ["A", -10],
    ["B", -10],
    ["A", -20],
  ] as const)
    for (const month of ["01", "02", "03"]) {
      const date = "2026-" + month + "-02";
      await db.query(
        `INSERT INTO transactions(workspace_id,account_number,date,processed_date,original_amount,original_currency,charged_amount,charged_currency,description,type,status,provider,sync_run_id,dedup_hash,kind)
VALUES($1,$2,$3::date,$3::date,$4,'ILS',$4,'ILS','Sample Seller','normal','completed','max',$5,$6,'expense')`,
        [ws, account, date, amount, run, JSON.stringify([account, amount, date, sequence++])],
      );
    }
  const req = (workspace = ws, body?: unknown) =>
    new Request("http://localhost/api/insights" + (body ? "/recurring/review" : ""), {
      headers: {
        "x-workspace-id": String(workspace),
        "x-penny-access": "1",
        "content-type": "application/json",
      },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
  const read = async () => (await GET(req())).json();
  const data = await read();
  expect(data.series).toHaveLength(3);
  const { reviewId, merchant } = data.series.find(
    (s: { account: string; expectedAmount: number }) =>
      s.account === "A" && s.expectedAmount === 10,
  );
  expect(reviewId).toBeGreaterThan(0);
  const act = (action: string, scope = ws) => POST(req(scope, { merchant, reviewId, action }));
  expect((await act("ignore", other)).status).toBe(404);
  expect((await POST(req(ws, { merchant, action: "ignore" }))).status).toBe(404);
  expect(
    (await POST(req(ws, { merchant, reviewId: String(reviewId), action: "ignore" }))).status,
  ).toBe(400);
  await setAccountShare(ws, accountId, "totals", "owner");
  expect((await act("ignore")).status).toBe(404);
  expect((await read()).series).toMatchObject([{ account: "B" }]);
  viewer.id = owner;
  expect((await act("keep")).status).toBe(200);
  expect((await read()).series.filter((s: { reviewAfter?: string }) => s.reviewAfter)).toHaveLength(
    1,
  );
  expect((await act("ignore")).status).toBe(200);
  const hidden = await read();
  expect(hidden.series).toHaveLength(2);
  expect(hidden.ignoredSeries).toMatchObject([{ reviewId }]);
  const sibling = hidden.series[0];
  expect(
    (await POST(req(ws, { merchant, action: "ignore", reviewId: sibling.reviewId }))).status,
  ).toBe(200);
  expect((await POST(req(ws, { merchant, action: "ignore" }))).status).toBe(404);
  expect(
    (await POST(req(ws, { merchant, action: "restore", reviewId: sibling.reviewId }))).status,
  ).toBe(200);
  viewer.id = peer;
  await setAccountShare(ws, accountId, "private", "owner");
  expect((await act("restore")).status).toBe(404);
  expect((await read()).ignoredSeries).toHaveLength(0);
  viewer.id = owner;
  expect((await act("restore")).status).toBe(200);
  expect((await read()).series).toHaveLength(3);

  const manual = createManualRecurring(requireV3Database(), ws);
  const manualId = await manual.create({
    name: "Manual",
    cadence: "monthly",
    startDate: "2026-01-01",
  });
  await manual.setAttached(manualId, reviewId, true);
  expect(
    (await POST(req(ws, { merchant: "Manual", action: "ignore", reviewId: -manualId }))).status,
  ).toBe(404);
  await setInsightState(ws, recurringReviewKey("Manual"), "dismissed");
  viewer.id = peer;
  expect((await read()).ignoredSeries).toHaveLength(0);
  viewer.id = owner;
  expect((await read()).ignoredSeries).toMatchObject([{ reviewId: -manualId }]);
  expect(
    (await POST(req(ws, { merchant: "Manual", action: "restore", reviewId: -manualId }))).status,
  ).toBe(200);
  expect((await read()).ignoredSeries).toHaveLength(0);
  for (const key of [seriesReviewKey(reviewId), recurringReviewKey(merchant)]) {
    expect((await suggest(req(ws, { key, action: "dismissed" }))).status).toBe(400);
  }
});

it("keeps the same anchor on backfill but starts fresh after a break in the series", () => {
  const row = (date: string, transactionId: number) => ({
    merchant: "Fixture",
    account: "A",
    currency: "ILS",
    amount: -10,
    date,
    transactionId,
  });
  const original = [row("2026-02-02", 2), row("2026-03-02", 3)];
  expect(detectRecurring(original)[0].reviewId).toBe(2);
  expect(
    detectRecurring([...original, row("2026-01-02", 4), row("2025-06-02", 1)])[0].reviewId,
  ).toBe(2);
  expect(
    detectRecurring([...original, row("2026-08-02", 5), row("2026-09-02", 6)])[0].reviewId,
  ).toBe(5);
});
