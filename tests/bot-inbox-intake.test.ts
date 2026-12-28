import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let bot: typeof import("@/server/bot/inbox");
let testDb: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-bot-intake-"));
  process.env.TELEGRAM_BOT_TOKEN = "test-token";
  testDb = await createTestDatabase("penny_bot_inbox_intake");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  bot = await import("@/server/bot/inbox");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const context = () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7, 8, 9, 10]);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(png, { status: 200 })),
  );
  return {
    message: {
      message_id: 9,
      document: {
        file_id: "file",
        file_size: png.length,
        file_name: "receipt.png",
        mime_type: "image/png",
      },
    },
    api: { getFile: vi.fn(async () => ({ file_path: "path" })) },
    deleteMessage: vi.fn(async () => true),
  } as never;
};

describe("Telegram file intake", () => {
  it("downloads, stores, deletes the chat copy and proposes review", async () => {
    const card = await bot.intakeTelegramFile(context(), 1 as never);
    expect(card?.text).toContain("receipt.png");
    expect(card?.markup).toBeTruthy();
    const duplicate = await bot.intakeTelegramFile(context(), 1 as never);
    expect(duplicate?.text).toContain("כבר התקבל");
  });

  it("rejects oversized files before downloading", async () => {
    const oversized = {
      message: {
        message_id: 1,
        document: {
          file_id: "x",
          file_size: 11 * 1024 * 1024,
          file_name: "big.pdf",
          mime_type: "application/pdf",
        },
      },
      api: { getFile: vi.fn() },
      deleteMessage: vi.fn(),
    } as never;
    expect((await bot.intakeTelegramFile(oversized, 1))?.text).toContain("גדול מדי");
    expect(
      (await bot.intakeTelegramFile({ message: { message_id: 2 } } as never, 1))?.text,
    ).toBeUndefined();
  });
});
