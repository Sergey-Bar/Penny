import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let bot: typeof import("@/server/bot/index");
let settings: typeof import("@/server/db/queries/settings");

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-bot-send-"));
  const db = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db.getDb());
  settings = await import("@/server/db/queries/settings");
  bot = await import("@/server/bot/index");
  settings.setGlobalSetting("telegram_chat_id", "123");
  process.env.TELEGRAM_BOT_TOKEN = "test-token";
});

describe("sendPipBriefing", () => {
  it("sends and returns true when the bot is linked and quiet hours are off", async () => {
    const sendMessage = vi.fn().mockResolvedValue({});
    globalThis.__pennyBot = { api: { sendMessage } } as never;
    settings.updateAppSettings(1, { notifyQuietEnabled: false });
    await expect(bot.sendPipBriefing(1, "hello")).resolves.toBe(true);
    expect(sendMessage).toHaveBeenCalledWith(123, "hello");
  });

  it("does not send (or claim delivery) during quiet hours", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-18T12:00:00Z"));
    try {
      const sendMessage = vi.fn().mockResolvedValue({});
      globalThis.__pennyBot = { api: { sendMessage } } as never;
      settings.updateAppSettings(1, {
        notifyQuietEnabled: true,
        notifyQuietStart: "00:00",
        notifyQuietEnd: "23:59",
      });
      await expect(bot.sendPipBriefing(1, "hello")).resolves.toBe(false);
      expect(sendMessage).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns false for no bot, no chat, empty text or a bad workspace", async () => {
    globalThis.__pennyBot = undefined;
    await expect(bot.sendPipBriefing(1, "hello")).resolves.toBe(false);
    globalThis.__pennyBot = { api: { sendMessage: vi.fn() } } as never;
    await expect(bot.sendPipBriefing(1, "")).resolves.toBe(false);
    await expect(bot.sendPipBriefing(0, "hello")).resolves.toBe(false);
  });
});
