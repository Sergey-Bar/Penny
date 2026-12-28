import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-bot-sms-"));
  vi.resetModules();
  globalThis.__pennyDataKey = undefined;
  globalThis.__pennySmsProposals = undefined;
  const { createTestDatabase } = await import("./v3/helpers/postgres");
  testDb = await createTestDatabase("penny_bot_sms");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  (await import("@/server/db")).getDb();
});

afterAll(async () => {
  const { closeV3Databases } = await import("@/server/v3/db");
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  const { stopSharedPostgres } = await import("./v3/helpers/postgres");
  await stopSharedPostgres();
});

beforeEach(() => {
  globalThis.__pennySmsProposals?.clear();
});

describe("bot bank texts", () => {
  it("proposes a texted charge and saves it once as a pending manual row", async () => {
    const { smsCard, smsAction } = await import("@/server/bot/sms");
    const { listAllWorkspaceIds } = await import("@/server/lib/workspace-context");
    const ws = (await listAllWorkspaceIds())[0];

    expect(await smsCard("מה המצב?", "2026-11-22")).toBeNull();
    const card = await smsCard(
      'בכרטיסך המסתיים ב-1234 אושרה עסקה ב-שופרסל בסך 99.90 ש"ח',
      "2026-11-22",
    );
    const [save, ignore] = card!.markup.inline_keyboard[0].map((b) => b.callback_data);
    expect(save.length).toBeLessThanOrEqual(64); // Telegram's callback data limit

    expect(await smsAction(ws, save)).toContain("נשמר");
    expect(await smsAction(ws, save)).toContain("פג תוקף"); // a second tap does not save twice
    expect(await smsAction(ws, ignore)).toContain("פג תוקף");
    expect(
      await testDb.owner.all<{ charged_amount: number; status: string }>(
        "SELECT charged_amount::float8 AS charged_amount, status FROM transactions WHERE dedup_hash LIKE 'sms:%'",
      ),
    ).toEqual([{ charged_amount: -99.9, status: "pending" }]);
  });

  it("leaves out the card line when the text carries no last four digits", async () => {
    const { smsCard, smsAction } = await import("@/server/bot/sms");
    const { listAllWorkspaceIds } = await import("@/server/lib/workspace-context");
    const ws = (await listAllWorkspaceIds())[0];

    const card = (await smsCard('אושרה עסקה ב-שופרסל בסך 99.90 ש"ח', "2026-11-22"))!;
    expect(card).not.toBeNull();
    expect(card.text).not.toContain("כרטיס");
    const [, ignore] = card.markup.inline_keyboard[0].map((b) => b.callback_data);

    expect(await smsAction(ws, ignore)).toContain("לא נשמר");
    expect(await smsAction(ws, ignore)).toContain("פג תוקף");
  });

  it("expires the oldest proposal once more than 50 are pending", async () => {
    const { smsCard, smsAction } = await import("@/server/bot/sms");
    const { listAllWorkspaceIds } = await import("@/server/lib/workspace-context");
    const ws = (await listAllWorkspaceIds())[0];

    const text = 'אושרה עסקה ב-שופרסל בסך 10.00 ש"ח';
    let first = "";
    let lastIgnore = "";
    for (let i = 0; i < 51; i++) {
      const card = (await smsCard(text, "2026-11-22"))!;
      const [save, ignore] = card.markup.inline_keyboard[0].map((b) => b.callback_data);
      if (i === 0) first = save;
      if (i === 50) lastIgnore = ignore;
    }

    expect(globalThis.__pennySmsProposals?.size).toBe(50);
    expect(await smsAction(ws, first)).toContain("פג תוקף");
    expect(await smsAction(ws, lastIgnore)).toContain("לא נשמר");
  });

  it("keeps a pending proposal across a restart (an empty in-memory cache)", async () => {
    const { smsCard, smsAction } = await import("@/server/bot/sms");
    const { listAllWorkspaceIds } = await import("@/server/lib/workspace-context");
    const ws = (await listAllWorkspaceIds())[0];
    const card = (await smsCard('אושרה עסקה ב-שופרסל בסך 45.00 ש"ח', "2026-11-22"))!;
    const [save] = card.markup.inline_keyboard[0].map((b) => b.callback_data);
    globalThis.__pennySmsProposals?.clear();
    expect(await smsAction(ws, save)).toContain("נשמר");
  });
});
