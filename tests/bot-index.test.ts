import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

const digestSend = vi.hoisted(() => ({ send: vi.fn(async () => undefined) }));
vi.mock("@/server/bot/digest", () => ({ sendScheduledDigest: digestSend.send }));

const holder = vi.hoisted(() => ({
  conflict: false,
  instances: [] as {
    handlers: Map<string, (ctx: unknown) => Promise<void>>;
    api: { setMyCommands: ReturnType<typeof vi.fn>; sendMessage: ReturnType<typeof vi.fn> };
    catch: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }[],
}));

vi.mock("grammy", () => {
  class Bot {
    handlers = new Map<string, (ctx: unknown) => Promise<void>>();
    api = { setMyCommands: vi.fn(async () => undefined), sendMessage: vi.fn(async () => ({})) };
    catch = vi.fn();
    start = vi.fn(async () => {
      if (holder.conflict)
        throw Object.assign(new Error("Conflict: terminated by other getUpdates request"), {
          error_code: 409,
        });
    });
    stop = vi.fn(async () => undefined);
    constructor() {
      holder.instances.push(this);
    }
    on(event: string, handler: (ctx: unknown) => Promise<void>) {
      this.handlers.set(event, handler);
      return this;
    }
  }
  class InputFile {
    constructor(
      readonly data: unknown,
      readonly name: string,
    ) {}
  }
  return { Bot, InputFile };
});

let startBot: typeof import("@/server/bot/index").startBot;
let testDb: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-bot-index-"));
  process.env.TELEGRAM_BOT_TOKEN = "token";
  process.env.TELEGRAM_CHAT_ID = "1";
  process.env.PENNY_UPDATE_CHECK = "0";
  testDb = await createTestDatabase("penny_bot_index");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  const db = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db.getDb());
  startBot = (await import("@/server/bot/index")).startBot;
});

afterAll(async () => {
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;
  delete process.env.PENNY_UPDATE_CHECK;
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

const context = (overrides: Record<string, unknown> = {}) => ({
  chat: { id: 1 },
  message: { message_id: 1, text: "hello" },
  reply: vi.fn(async () => undefined),
  replyWithDocument: vi.fn(async () => undefined),
  answerCallbackQuery: vi.fn(async () => undefined),
  editMessageText: vi.fn(async () => undefined),
  deleteMessage: vi.fn(async () => true),
  api: { getFile: vi.fn(async () => ({ file_path: "path" })) },
  ...overrides,
});

describe("bot wiring", () => {
  it("runs the digest interval", async () => {
    globalThis.__pennyBot = undefined;
    globalThis.__pennyUpdateCheck = true;
    globalThis.__pennyDigest = false;
    const interval = vi.spyOn(globalThis, "setInterval");
    startBot();
    const call = interval.mock.calls.find((entry) => entry[1] === 900000)?.[0];
    expect(call).toBeTypeOf("function");
    await (call as () => Promise<void>)();
    expect(digestSend.send).toHaveBeenCalled();
    interval.mockRestore();
  });

  it("stops its timers when Telegram reports a 409 conflict", async () => {
    globalThis.__pennyBot = undefined;
    globalThis.__pennyUpdateCheck = true;
    globalThis.__pennyDigest = false;
    holder.conflict = true;
    const clear = vi.spyOn(globalThis, "clearInterval");
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      startBot();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(globalThis.__pennyBot).toBeUndefined();
      expect(clear).toHaveBeenCalled();
      expect(error).toHaveBeenCalledWith(expect.stringContaining("409"));
      expect(holder.instances.at(-1)!.stop).toHaveBeenCalled();
    } finally {
      holder.conflict = false;
      clear.mockRestore();
      error.mockRestore();
    }
  });

  it("registers handlers and answers text, files and callbacks", async () => {
    globalThis.__pennyBot = undefined;
    globalThis.__pennyUpdateCheck = true;
    globalThis.__pennyDigest = true;
    startBot();
    const bot = holder.instances.at(-1)!;
    expect(bot.handlers.has("message:text")).toBe(true);

    const textHandler = bot.handlers.get("message:text")!;
    const today = context({ message: { message_id: 1, text: "/today" } });
    await textHandler(today);
    expect(today.reply).toHaveBeenCalled();

    const accountant = context({ message: { message_id: 2, text: "/accountant" } });
    await textHandler(accountant);
    expect(accountant.replyWithDocument).toHaveBeenCalled();

    const old = context({ message: { message_id: 3, text: "/short" } });
    await textHandler(old);
    expect(old.reply).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ parse_mode: "HTML" }),
    );

    const free = context({ message: { message_id: 4, text: "how much did I spend?" } });
    await textHandler(free);
    expect(free.reply).toHaveBeenCalled();

    const other = context({ chat: { id: 2 }, message: { message_id: 5, text: "/short" } });
    await textHandler(other);
    expect(other.reply).not.toHaveBeenCalled();

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
            status: 200,
          }),
      ),
    );
    const file = context({
      message: {
        message_id: 6,
        photo: [{ file_id: "photo", file_size: 8 }],
      },
    });
    await bot.handlers.get("message:photo")!(file);
    expect(file.reply).toHaveBeenCalled();
    vi.unstubAllGlobals();

    const callback = context({ callbackQuery: { data: "m:/today" } });
    await bot.handlers.get("callback_query:data")!(callback);
    expect(callback.editMessageText).toHaveBeenCalled();

    const inbox = context({ callbackQuery: { data: "m:/inbox" } });
    await bot.handlers.get("callback_query:data")!(inbox);
    expect(inbox.editMessageText).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ parse_mode: "HTML" }),
    );

    for (const tab of ["m:/agenda", "m:/coverage", "m:/more"]) {
      const menu = context({ callbackQuery: { data: tab } });
      await bot.handlers.get("callback_query:data")!(menu);
      expect(menu.editMessageText).toHaveBeenCalled();
    }

    const categorize = context({ message: { message_id: 7, text: "/categorize" } });
    await textHandler(categorize);
    expect(categorize.reply).toHaveBeenCalled();

    const doc = context({ callbackQuery: { data: "d1:e:1" } });
    await bot.handlers.get("callback_query:data")!(doc);
    expect(doc.editMessageText).toHaveBeenCalled();

    const unknown = context({ callbackQuery: { data: "z:1" } });
    await bot.handlers.get("callback_query:data")!(unknown);
    expect(unknown.answerCallbackQuery).toHaveBeenCalled();
  });
});
