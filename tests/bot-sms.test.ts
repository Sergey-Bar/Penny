import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

beforeAll(() => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-bot-sms-"));
  vi.resetModules();
  globalThis.__pennyDataKey = undefined;
});

describe("bot bank texts", () => {
  it("proposes a texted charge and saves it once as a pending manual row", async () => {
    const { smsCard, smsAction } = await import("@/server/bot/sms");
    const { getDb } = await import("@/server/db");
    const { listAllWorkspaceIds } = await import("@/server/lib/workspace-context");
    const ws = listAllWorkspaceIds()[0];

    expect(smsCard("מה המצב?", "2026-11-22")).toBeNull();
    const card = smsCard('בכרטיסך המסתיים ב-1234 אושרה עסקה ב-שופרסל בסך 99.90 ש"ח', "2026-11-22");
    const [save, ignore] = card!.markup.inline_keyboard[0].map((b) => b.callback_data);
    expect(save.length).toBeLessThanOrEqual(64); // Telegram's callback data limit

    expect(smsAction(ws, save)).toContain("נשמר");
    expect(smsAction(ws, save)).toContain("פג תוקף"); // a second tap does not save twice
    expect(smsAction(ws, ignore)).toContain("פג תוקף");
    expect(
      getDb()
        .prepare("SELECT charged_amount, status FROM transactions WHERE dedup_hash LIKE 'sms:%'")
        .all(),
    ).toEqual([{ charged_amount: -99.9, status: "pending" }]);
  });

  it("leaves out the card line when the text carries no last four digits", async () => {
    const { smsCard, smsAction } = await import("@/server/bot/sms");
    const { listAllWorkspaceIds } = await import("@/server/lib/workspace-context");
    const ws = listAllWorkspaceIds()[0];

    const card = smsCard('אושרה עסקה ב-שופרסל בסך 99.90 ש"ח', "2026-11-22")!;
    expect(card).not.toBeNull();
    expect(card.text).not.toContain("כרטיס");
    const [, ignore] = card.markup.inline_keyboard[0].map((b) => b.callback_data);

    expect(smsAction(ws, ignore)).toContain("לא נשמר");
    expect(smsAction(ws, ignore)).toContain("פג תוקף");
  });

  it("expires the oldest proposal once more than 50 are pending", async () => {
    const { smsCard, smsAction } = await import("@/server/bot/sms");
    const { listAllWorkspaceIds } = await import("@/server/lib/workspace-context");
    const ws = listAllWorkspaceIds()[0];

    globalThis.__pennySmsProposals?.clear();
    const text = 'אושרה עסקה ב-שופרסל בסך 10.00 ש"ח';
    let first = "";
    let lastIgnore = "";
    for (let i = 0; i < 51; i++) {
      const card = smsCard(text, "2026-11-22")!;
      const [save, ignore] = card.markup.inline_keyboard[0].map((b) => b.callback_data);
      if (i === 0) first = save;
      if (i === 50) lastIgnore = ignore;
    }

    expect(globalThis.__pennySmsProposals?.size).toBe(50);
    expect(smsAction(ws, first)).toContain("פג תוקף");
    expect(smsAction(ws, lastIgnore)).toContain("לא נשמר");
  });

  it("keeps a pending proposal across a restart (an empty in-memory cache)", async () => {
    const { smsCard, smsAction } = await import("@/server/bot/sms");
    const { listAllWorkspaceIds } = await import("@/server/lib/workspace-context");
    const ws = listAllWorkspaceIds()[0];
    const card = smsCard('אושרה עסקה ב-שופרסל בסך 45.00 ש"ח', "2026-11-22")!;
    const [save] = card.markup.inline_keyboard[0].map((b) => b.callback_data);
    globalThis.__pennySmsProposals?.clear();
    expect(smsAction(ws, save)).toContain("נשמר");
  });
});
