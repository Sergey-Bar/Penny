import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handleCommand: vi.fn(),
  splitMessage: vi.fn(),
  menuMarkup: vi.fn(),
  MENU_LABEL: "☰",
  MENU_PREFIX: "m:",
  BOT_COMMANDS: [],
  categorizeAction: vi.fn(),
  categorizeCard: vi.fn(),
  CAT_PREFIX: "c:",
  smsAction: vi.fn(),
  smsCard: vi.fn(),
  SMS_PREFIX: "s:",
  getBotConfig: vi.fn(),
  getHideAmounts: vi.fn(),
  linkChat: vi.fn(),
  APP_LOCKED_MESSAGE: "locked",
  isKeyLocked: vi.fn(),
  listAllWorkspaceIds: vi.fn(),
  israelDay: vi.fn(),
  israelToday: vi.fn(),
  getActivitySnapshot: vi.fn(),
  createUpdateNotifier: vi.fn(),
  HOW_TO_UPDATE: { source: "how" },
  currentInstall: vi.fn(),
  latestUpdate: vi.fn(),
  updatesEnabled: vi.fn(),
  redactError: vi.fn(),
  getAppSettings: vi.fn(),
  getGlobalSetting: vi.fn(),
  setGlobalSetting: vi.fn(),
  inQuietHours: vi.fn(),
  intakeTelegramFile: vi.fn(),
  inboxCallback: vi.fn(),
  inboxListText: vi.fn(),
  insightCallback: vi.fn(),
  todayCard: vi.fn(),
  agendaCard: vi.fn(),
  coverageCard: vi.fn(),
  moreCard: vi.fn(),
  answerForTelegram: vi.fn(),
  accountantFile: vi.fn(),
  sendScheduledDigest: vi.fn(),
  buildCoachDigest: vi.fn(),
  botLocale: vi.fn(),
  txt: vi.fn(),
  spendFeedback: vi.fn(),
  billReminders: vi.fn(),
  pendingToSend: vi.fn(),
  listInbox: vi.fn(),
  getDb: vi.fn(),
  syncAlert: vi.fn(),
  parseSyncError: vi.fn(),
  runAllWorkspaces: vi.fn(),
}));

const holder = vi.hoisted(() => ({
  conflict: false,
  startError: null as unknown,
  setCommandsError: null as unknown,
  stopError: null as unknown,
  instances: [] as {
    handlers: Map<string, (ctx: unknown) => Promise<unknown>>;
    api: { setMyCommands: ReturnType<typeof vi.fn>; sendMessage: ReturnType<typeof vi.fn> };
    catch: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }[],
}));

vi.mock("grammy", () => {
  class Bot {
    handlers = new Map<string, (ctx: unknown) => Promise<unknown>>();
    api = {
      setMyCommands: vi.fn(async () => {
        if (holder.setCommandsError) throw holder.setCommandsError;
      }),
      sendMessage: vi.fn(async () => ({})),
    };
    catch = vi.fn();
    stop = vi.fn(async () => {
      if (holder.stopError) throw holder.stopError;
    });
    start = vi.fn(async () => {
      if (holder.conflict)
        throw Object.assign(new Error("Conflict: terminated by other getUpdates request"), {
          error_code: 409,
        });
      if (holder.startError) throw holder.startError;
    });
    constructor(readonly token: string) {
      holder.instances.push(this);
    }
    on(event: string, handler: (ctx: unknown) => Promise<unknown>) {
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

vi.mock("@/server/bot/commands", () => ({
  handleCommand: mocks.handleCommand,
  splitMessage: mocks.splitMessage,
  menuMarkup: mocks.menuMarkup,
  MENU_LABEL: mocks.MENU_LABEL,
  MENU_PREFIX: mocks.MENU_PREFIX,
  BOT_COMMANDS: mocks.BOT_COMMANDS,
}));
vi.mock("@/server/bot/categorize", () => ({
  categorizeAction: mocks.categorizeAction,
  categorizeCard: mocks.categorizeCard,
  CAT_PREFIX: mocks.CAT_PREFIX,
}));
vi.mock("@/server/bot/sms", () => ({
  smsAction: mocks.smsAction,
  smsCard: mocks.smsCard,
  SMS_PREFIX: mocks.SMS_PREFIX,
}));
vi.mock("@/server/bot/config", () => ({
  getBotConfig: mocks.getBotConfig,
  getHideAmounts: mocks.getHideAmounts,
  linkChat: mocks.linkChat,
}));
vi.mock("@/server/lib/encryption", () => ({
  APP_LOCKED_MESSAGE: mocks.APP_LOCKED_MESSAGE,
  isKeyLocked: mocks.isKeyLocked,
}));
vi.mock("@/server/lib/workspace-context", () => ({
  listAllWorkspaceIds: mocks.listAllWorkspaceIds,
}));
vi.mock("@/server/lib/date-utils", () => ({
  israelDay: mocks.israelDay,
  israelToday: mocks.israelToday,
}));
vi.mock("@/server/sync/activity", () => ({ getActivitySnapshot: mocks.getActivitySnapshot }));
vi.mock("@/server/update/check", () => ({
  createUpdateNotifier: mocks.createUpdateNotifier,
  HOW_TO_UPDATE: mocks.HOW_TO_UPDATE,
}));
vi.mock("@/server/update/latest", () => ({
  currentInstall: mocks.currentInstall,
  latestUpdate: mocks.latestUpdate,
  updatesEnabled: mocks.updatesEnabled,
}));
vi.mock("@/server/lib/redact", () => ({ redactError: mocks.redactError }));
vi.mock("@/server/db/queries/settings", () => ({
  getAppSettings: mocks.getAppSettings,
  getGlobalSetting: mocks.getGlobalSetting,
  setGlobalSetting: mocks.setGlobalSetting,
}));
vi.mock("@/lib/digest-schedule", () => ({ inQuietHours: mocks.inQuietHours }));
vi.mock("@/server/bot/inbox", () => ({
  intakeTelegramFile: mocks.intakeTelegramFile,
  inboxCallback: mocks.inboxCallback,
  inboxListText: mocks.inboxListText,
}));
vi.mock("@/server/bot/today", () => ({
  insightCallback: mocks.insightCallback,
  todayCard: mocks.todayCard,
  agendaCard: mocks.agendaCard,
  coverageCard: mocks.coverageCard,
  moreCard: mocks.moreCard,
}));
vi.mock("@/server/bot/ask", () => ({ answerForTelegram: mocks.answerForTelegram }));
vi.mock("@/server/bot/business", () => ({ accountantFile: mocks.accountantFile }));
vi.mock("@/server/bot/digest", () => ({ sendScheduledDigest: mocks.sendScheduledDigest }));
vi.mock("@/server/coach/digest", () => ({ buildCoachDigest: mocks.buildCoachDigest }));
vi.mock("@/server/bot/format", () => ({ botLocale: mocks.botLocale, txt: mocks.txt }));
vi.mock("@/server/bot/feedback", () => ({ spendFeedback: mocks.spendFeedback }));
vi.mock("@/server/insights/bill-reminders", () => ({ billReminders: mocks.billReminders }));
vi.mock("@/lib/bill-reminders", () => ({ pendingToSend: mocks.pendingToSend }));
vi.mock("@/server/documents/repository", () => ({ listInbox: mocks.listInbox }));
vi.mock("@/server/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/lib/sync-alert", () => ({ syncAlert: mocks.syncAlert }));
vi.mock("@/lib/sync-errors", () => ({ parseSyncError: mocks.parseSyncError }));
vi.mock("@/i18n/messages/he.json", () => ({
  default: { syncErrors: { auth: "Authentication failed", unknown: "Unknown failure" } },
}));
vi.mock("@/server/sync/orchestrator", () => ({ runAllWorkspaces: mocks.runAllWorkspaces }));

import * as bot from "@/server/bot/index";

let chat = 100;

function resetMocks(): void {
  for (const value of Object.values(mocks)) {
    const candidate = value as { mockReset?: () => void };
    candidate.mockReset?.();
  }
}

beforeEach(() => {
  chat += 1;
  resetMocks();
  holder.conflict = false;
  holder.startError = null;
  holder.setCommandsError = null;
  holder.stopError = null;
  globalThis.__pennyBot = undefined;
  globalThis.__pennyBotTimers = undefined;
  globalThis.__pennyDigest = true;
  globalThis.__pennyUpdateCheck = true;

  mocks.handleCommand.mockResolvedValue("ok");
  mocks.splitMessage.mockImplementation((text: string) => [text]);
  mocks.menuMarkup.mockImplementation((cmd?: string) => ({
    inline_keyboard: [[{ text: cmd ?? "menu", callback_data: "m:x" }]],
  }));
  mocks.getBotConfig.mockReturnValue({ token: "token", chatId: chat, username: null, code: null });
  mocks.getHideAmounts.mockReturnValue(false);
  mocks.linkChat.mockReturnValue(true);
  mocks.isKeyLocked.mockReturnValue(false);
  mocks.listAllWorkspaceIds.mockReturnValue([1]);
  mocks.israelDay.mockImplementation((at: string) => at.slice(0, 10));
  mocks.israelToday.mockReturnValue("2026-12-05");
  mocks.getActivitySnapshot.mockReturnValue({ sync: { active: false } });
  mocks.createUpdateNotifier.mockImplementation(() => vi.fn(async () => undefined));
  mocks.currentInstall.mockReturnValue("source");
  mocks.latestUpdate.mockResolvedValue(null);
  mocks.updatesEnabled.mockReturnValue(false);
  mocks.redactError.mockImplementation((error: unknown) => String(error));
  mocks.getAppSettings.mockReturnValue({
    notifyQuietEnabled: false,
    notifyQuietStart: "00:00",
    notifyQuietEnd: "00:00",
  });
  mocks.getGlobalSetting.mockReturnValue(null);
  mocks.inQuietHours.mockReturnValue(false);
  mocks.intakeTelegramFile.mockResolvedValue(null);
  mocks.inboxCallback.mockResolvedValue(null);
  mocks.inboxListText.mockReturnValue("inbox");
  mocks.insightCallback.mockResolvedValue(null);
  mocks.todayCard.mockReturnValue({ text: "today", markup: {} });
  mocks.agendaCard.mockReturnValue({ text: "agenda" });
  mocks.coverageCard.mockReturnValue({ text: "coverage" });
  mocks.moreCard.mockReturnValue({ text: "more", markup: {} });
  mocks.answerForTelegram.mockResolvedValue(null);
  mocks.accountantFile.mockReturnValue({ buffer: Buffer.from("x"), filename: "bundle.xlsx" });
  mocks.sendScheduledDigest.mockResolvedValue(undefined);
  mocks.buildCoachDigest.mockResolvedValue({});
  mocks.botLocale.mockReturnValue("he");
  mocks.txt.mockImplementation((_locale: string, he: string) => he);
  mocks.spendFeedback.mockReturnValue(null);
  mocks.billReminders.mockReturnValue([]);
  mocks.pendingToSend.mockReturnValue({ send: [], keep: [] });
  mocks.listInbox.mockReturnValue([]);
  mocks.syncAlert.mockReturnValue("alert");
  mocks.parseSyncError.mockReturnValue({ key: "auth" });
  mocks.runAllWorkspaces.mockResolvedValue([]);
  mocks.categorizeAction.mockReturnValue(null);
  mocks.categorizeCard.mockReturnValue({ text: "cat", markup: {} });
  mocks.smsAction.mockReturnValue("saved");
  mocks.smsCard.mockReturnValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
  globalThis.__pennyBot = undefined;
  globalThis.__pennyBotTimers = undefined;
});

function boot(overrides: Record<string, unknown> = {}) {
  mocks.getBotConfig.mockReturnValue({
    token: "token",
    chatId: chat,
    username: null,
    code: null,
    ...overrides,
  });
  const before = holder.instances.length;
  bot.startBot();
  if (holder.instances.length === before) return null;
  const instance = holder.instances.at(-1)!;
  return {
    instance,
    text: instance.handlers.get("message:text")!,
    file: instance.handlers.get("message:document")!,
    photo: instance.handlers.get("message:photo")!,
    callback: instance.handlers.get("callback_query:data")!,
  };
}

const context = (overrides: Record<string, unknown> = {}) => ({
  chat: { id: chat },
  message: { message_id: 1, text: "/x" },
  reply: vi.fn(async () => undefined),
  replyWithDocument: vi.fn(async () => undefined),
  answerCallbackQuery: vi.fn(async () => undefined),
  editMessageText: vi.fn(async () => undefined),
  api: { getFile: vi.fn(async () => ({ file_path: "path" })) },
  ...overrides,
});

describe("bot startup and linking", () => {
  it("does nothing without a token or when a bot already exists", () => {
    mocks.getBotConfig.mockReturnValue({ token: null, chatId: null, username: null, code: null });
    const before = holder.instances.length;
    bot.startBot();
    expect(holder.instances.length).toBe(before);

    mocks.getBotConfig.mockReturnValue({
      token: "token",
      chatId: chat,
      username: null,
      code: null,
    });
    globalThis.__pennyBot = {} as never;
    bot.startBot();
    expect(holder.instances.length).toBe(before);
  });

  it("links the first chat with a code and ignores a wrong code", async () => {
    const wiring = boot({ chatId: null })!;
    const ok = context({ message: { message_id: 1, text: " /start abc " } });
    await wiring.text(ok);
    expect(mocks.linkChat).toHaveBeenCalledWith("abc", chat);
    expect(ok.reply).toHaveBeenCalledWith(
      expect.stringContaining("מחובר"),
      expect.objectContaining({ reply_markup: expect.anything() }),
    );

    mocks.linkChat.mockReturnValue(false);
    const bad = context({ message: { message_id: 2, text: "/start nope" } });
    await wiring.text(bad);
    expect(bad.reply).not.toHaveBeenCalled();

    const notACommand = context({ message: { message_id: 3, text: "hello" } });
    await wiring.text(notACommand);
    expect(notACommand.reply).not.toHaveBeenCalled();
  });

  it("stops all timers on a 409 conflict and logs other start failures", async () => {
    const timer = setTimeout(() => undefined, 1);
    globalThis.__pennyBotTimers = new Set([timer]);
    const clear = vi.spyOn(globalThis, "clearInterval");
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    holder.conflict = true;
    boot();
    await Promise.resolve();
    expect(globalThis.__pennyBot).toBeUndefined();
    expect(clear).toHaveBeenCalledWith(timer);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("409"));

    clear.mockClear();
    globalThis.__pennyBot = undefined;
    globalThis.__pennyBotTimers = undefined;
    globalThis.__pennyDigest = true;
    holder.conflict = true;
    holder.stopError = new Error("stop failed");
    boot();
    await Promise.resolve();
    expect(clear).not.toHaveBeenCalled();
    expect(globalThis.__pennyDigest).toBe(false);

    holder.conflict = false;
    holder.stopError = null;
    holder.startError = new Error("poll failed");
    globalThis.__pennyBot = undefined;
    boot();
    await Promise.resolve();
    expect(error).toHaveBeenCalledWith(
      "[bot] another poller already uses this token (409); stopping timers",
    );
    expect(error).toHaveBeenCalledWith("[bot]", expect.stringContaining("poll failed"));

    globalThis.__pennyBot = undefined;
    const wiring = boot()!;
    const onError = wiring.instance.catch.mock.calls[0][0] as (error: unknown) => void;
    onError(new Error("handler failed"));
    expect(error).toHaveBeenCalledWith("[bot]", expect.stringContaining("handler failed"));
  });

  it("passes arbitrary start errors through the redactor", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    holder.startError = { code: "boom" };
    boot();
    await Promise.resolve();
    expect(mocks.redactError).toHaveBeenCalled();
    expect(error).toHaveBeenCalled();

    holder.startError = null;
    holder.setCommandsError = new Error("commands failed");
    globalThis.__pennyBot = undefined;
    boot();
    await Promise.resolve();
    expect(holder.instances.at(-1)!.api.setMyCommands).toHaveBeenCalled();
  });
});

describe("bot text authorization and answers", () => {
  it("replies locked before any rate or command handling", async () => {
    const wiring = boot()!;
    mocks.isKeyLocked.mockReturnValue(true);
    const ctx = context({ message: { message_id: 1, text: "/today" } });
    await wiring.text(ctx);
    expect(ctx.reply).toHaveBeenCalledWith("locked");
    expect(mocks.handleCommand).not.toHaveBeenCalled();
  });

  it("ignores other chats and caps a chat at twenty messages", async () => {
    const wiring = boot()!;
    mocks.handleCommand.mockImplementation((_text: string, from: number) =>
      Promise.resolve(from === chat ? "ok" : null),
    );
    const other = context({ chat: { id: chat + 1 }, message: { message_id: 1, text: "/x" } });
    await wiring.text(other);
    expect(other.reply).not.toHaveBeenCalled();
    expect(mocks.handleCommand).toHaveBeenCalledWith(
      "/x",
      chat + 1,
      expect.anything(),
      expect.anything(),
    );

    for (let i = 0; i < 20; i += 1) {
      const ctx = context({ message: { message_id: i, text: "/x" } });
      await wiring.text(ctx);
      expect(ctx.reply).toHaveBeenCalledTimes(1);
    }
    const limited = context({ message: { message_id: 99, text: "/x" } });
    await wiring.text(limited);
    expect(limited.reply).not.toHaveBeenCalled();
  });

  it("turns a pasted card charge into a confirm card", async () => {
    const wiring = boot()!;
    mocks.smsCard.mockReturnValue({ text: "save?", markup: { inline_keyboard: [] } });
    const ctx = context({ message: { message_id: 1, text: "charged 10" } });
    await wiring.text(ctx);
    expect(mocks.smsCard).toHaveBeenCalledWith("charged 10", "2026-12-05");
    expect(ctx.reply).toHaveBeenCalledWith("save?", { reply_markup: { inline_keyboard: [] } });
  });

  it("stops free text when there is no workspace or the answer is empty", async () => {
    const wiring = boot()!;
    mocks.listAllWorkspaceIds.mockReturnValue([]);
    const noWs = context({ message: { message_id: 1, text: "how much?" } });
    await wiring.text(noWs);
    expect(noWs.reply).not.toHaveBeenCalled();

    mocks.listAllWorkspaceIds.mockReturnValue([1]);
    mocks.answerForTelegram.mockResolvedValue(null);
    const noAnswer = context({ message: { message_id: 2, text: "how much?" } });
    await wiring.text(noAnswer);
    expect(noAnswer.reply).not.toHaveBeenCalled();

    mocks.answerForTelegram.mockRejectedValue(new Error("model down"));
    const failed = context({ message: { message_id: 3, text: "how much?" } });
    await wiring.text(failed);
    expect(failed.reply).not.toHaveBeenCalled();
  });

  it("sends a long free-text answer in parts with the menu on the last part", async () => {
    const wiring = boot()!;
    mocks.answerForTelegram.mockResolvedValue("one\ntwo");
    mocks.splitMessage.mockReturnValue(["one", "two"]);
    const ctx = context({ message: { message_id: 1, text: "how much?" } });
    await wiring.text(ctx);
    expect(ctx.reply).toHaveBeenCalledTimes(2);
    expect(mocks.menuMarkup).toHaveBeenCalled();
  });

  it("sends the accountant file or a friendly fallback", async () => {
    const wiring = boot()!;
    const ok = context({ message: { message_id: 1, text: "/accountant" } });
    await wiring.text(ok);
    expect(ok.replyWithDocument).toHaveBeenCalled();

    mocks.accountantFile.mockImplementation(() => {
      throw new Error("no business data");
    });
    const missing = context({ message: { message_id: 2, text: "/accountant" } });
    await wiring.text(missing);
    expect(missing.reply).toHaveBeenCalledWith(expect.stringContaining("אין עדיין נתונים"));

    mocks.listAllWorkspaceIds.mockReturnValue([]);
    const noWs = context({ message: { message_id: 3, text: "/accountant" } });
    await wiring.text(noWs);
    expect(noWs.replyWithDocument).not.toHaveBeenCalled();
    expect(noWs.reply).toHaveBeenCalled();

    mocks.listAllWorkspaceIds.mockReturnValue([1]);
    mocks.getHideAmounts.mockReturnValue(true);
    const hidden = context({ message: { message_id: 4, text: "/accountant" } });
    await wiring.text(hidden);
    expect(hidden.replyWithDocument).not.toHaveBeenCalled();
    expect(hidden.reply).toHaveBeenCalledWith(
      expect.stringContaining("הסתרת סכומים"),
      expect.anything(),
    );
  });

  it("renders /today with and without a card markup", async () => {
    const wiring = boot()!;
    const withMarkup = context({ message: { message_id: 1, text: "/today" } });
    await wiring.text(withMarkup);
    expect(withMarkup.reply).toHaveBeenCalledWith("today", {
      parse_mode: "HTML",
      reply_markup: {},
    });

    mocks.todayCard.mockReturnValue({ text: "plain" });
    const without = context({ message: { message_id: 2, text: "/today" } });
    await wiring.text(without);
    expect(without.reply).toHaveBeenCalledWith("plain", {
      parse_mode: "HTML",
      reply_markup: expect.anything(),
    });

    mocks.listAllWorkspaceIds.mockReturnValue([]);
    const noWs = context({ message: { message_id: 3, text: "/today" } });
    await wiring.text(noWs);
    expect(noWs.reply).toHaveBeenCalled();
  });

  it("opens /categorize only with a workspace", async () => {
    const wiring = boot()!;
    const ctx = context({ message: { message_id: 1, text: "/categorize" } });
    await wiring.text(ctx);
    expect(ctx.reply).toHaveBeenCalledWith("cat", {
      parse_mode: "HTML",
      reply_markup: {},
    });

    mocks.listAllWorkspaceIds.mockReturnValue([]);
    const noWs = context({ message: { message_id: 2, text: "/categorize" } });
    await wiring.text(noWs);
    expect(noWs.reply).not.toHaveBeenCalled();
  });

  it("returns no reply when the command is not for this chat and splits multi-part replies", async () => {
    const wiring = boot()!;
    mocks.handleCommand.mockResolvedValue(null);
    const none = context({ message: { message_id: 1, text: "/x" } });
    await wiring.text(none);
    expect(none.reply).not.toHaveBeenCalled();

    mocks.handleCommand.mockResolvedValue("a\nb");
    mocks.splitMessage.mockReturnValue(["a", "b"]);
    const multi = context({ message: { message_id: 2, text: "/x@somebot" } });
    await wiring.text(multi);
    expect(multi.reply).toHaveBeenCalledTimes(2);
    expect(mocks.menuMarkup).toHaveBeenCalledWith("/x");
  });

  it("runs sync and reports success, provider failures, busy and other errors", async () => {
    const wiring = boot()!;
    mocks.handleCommand.mockImplementation(
      async (
        _text: string,
        _from: number,
        _cfg: unknown,
        deps: { runSync: () => Promise<string>; isSyncRunning?: () => boolean },
      ) => {
        deps.isSyncRunning?.();
        return deps.runSync();
      },
    );

    mocks.runAllWorkspaces.mockResolvedValue([
      { added: 2, providers: [{ ok: true }, { ok: false, label: "Leumi" }] },
      { added: 3, providers: [{ ok: true }] },
    ]);
    const failed = context({ message: { message_id: 1, text: "/sync" } });
    await wiring.text(failed);
    expect((failed.reply.mock.calls as unknown as unknown[][])[0][0]).toContain("Leumi");
    expect((failed.reply.mock.calls as unknown as unknown[][])[0][0]).toContain("⚠️");

    mocks.runAllWorkspaces.mockResolvedValue([
      { added: 4, providers: [{ ok: true }, { ok: true }] },
    ]);
    const success = context({ message: { message_id: 2, text: "/sync" } });
    await wiring.text(success);
    expect((success.reply.mock.calls as unknown as unknown[][])[0][0]).toContain("✓");

    mocks.runAllWorkspaces.mockRejectedValue(
      Object.assign(new Error("busy"), { name: "SyncBusyError" }),
    );
    const busy = context({ message: { message_id: 3, text: "/sync" } });
    await wiring.text(busy);
    expect((busy.reply.mock.calls as unknown as unknown[][])[0][0]).toContain("סנכרון כבר רץ");

    mocks.runAllWorkspaces.mockRejectedValue(new Error("boom"));
    const boom = context({ message: { message_id: 4, text: "/sync" } });
    await expect(wiring.text(boom)).rejects.toThrow("boom");
  });
});

describe("bot files", () => {
  it("ignores files from other chats, locked apps and missing workspaces", async () => {
    const wiring = boot()!;
    const wrongChat = context({ chat: { id: chat + 1 }, message: { message_id: 1, document: {} } });
    await wiring.file(wrongChat);
    expect(mocks.intakeTelegramFile).not.toHaveBeenCalled();

    mocks.isKeyLocked.mockReturnValue(true);
    const locked = context({ message: { message_id: 2, document: {} } });
    await wiring.file(locked);
    expect(locked.reply).toHaveBeenCalledWith("locked");

    mocks.isKeyLocked.mockReturnValue(false);
    mocks.listAllWorkspaceIds.mockReturnValue([]);
    const noWs = context({ message: { message_id: 3, document: {} } });
    await wiring.file(noWs);
    expect(mocks.intakeTelegramFile).not.toHaveBeenCalled();

    mocks.listAllWorkspaceIds.mockReturnValue([1]);
    const empty = context({ message: { message_id: 4, document: {} } });
    await wiring.file(empty);
    expect(empty.reply).not.toHaveBeenCalled();
  });

  it("rate-limits file uploads", async () => {
    const wiring = boot()!;
    mocks.handleCommand.mockResolvedValue("ok");
    for (let i = 0; i < 20; i += 1) {
      const ctx = context({ message: { message_id: i, text: "/x" } });
      await wiring.text(ctx);
    }
    const file = context({ message: { message_id: 99, document: {} } });
    await wiring.file(file);
    expect(mocks.intakeTelegramFile).not.toHaveBeenCalled();
    expect(file.reply).not.toHaveBeenCalled();
  });

  it("sends file cards in parts with and without their own markup", async () => {
    const wiring = boot()!;
    mocks.intakeTelegramFile.mockResolvedValue({
      text: "one\ntwo",
      markup: { inline_keyboard: [] },
    });
    mocks.splitMessage.mockReturnValue(["one", "two"]);
    const withMarkup = context({ message: { message_id: 1, document: {} } });
    await wiring.file(withMarkup);
    expect(withMarkup.reply).toHaveBeenCalledTimes(2);
    expect(withMarkup.reply).toHaveBeenLastCalledWith("two", {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: [] },
    });

    mocks.intakeTelegramFile.mockResolvedValue({ text: "one\ntwo" });
    const noMarkup = context({ message: { message_id: 2, photo: [{ file_id: "p" }] } });
    await wiring.photo(noMarkup);
    expect(noMarkup.reply).toHaveBeenLastCalledWith("two", {
      parse_mode: "HTML",
      reply_markup: expect.anything(),
    });
  });
});

describe("bot callbacks", () => {
  it("ignores callbacks from another chat, locked apps and rate limits", async () => {
    const wiring = boot()!;
    const wrongChat = context({
      chat: { id: chat + 1 },
      callbackQuery: { data: "m:/today" },
    });
    await wiring.callback(wrongChat);
    expect(wrongChat.answerCallbackQuery).toHaveBeenCalledWith();

    mocks.isKeyLocked.mockReturnValue(true);
    const locked = context({ callbackQuery: { data: "m:/today" } });
    await wiring.callback(locked);
    expect(locked.answerCallbackQuery).toHaveBeenCalledWith({
      text: "locked",
      show_alert: true,
    });

    mocks.isKeyLocked.mockReturnValue(false);
    for (let i = 0; i < 20; i += 1) {
      const ctx = context({ message: { message_id: i, text: "/x" } });
      await wiring.text(ctx);
    }
    const limited = context({ callbackQuery: { data: "m:/today" } });
    await wiring.callback(limited);
    expect(limited.answerCallbackQuery).toHaveBeenCalledWith({
      text: "Too many requests",
      show_alert: true,
    });
  });

  it("handles inbox and insight callbacks and their edit failures", async () => {
    const wiring = boot()!;
    mocks.listAllWorkspaceIds.mockReturnValue([]);
    const noWs = context({ callbackQuery: { data: "d1:e:1" } });
    await wiring.callback(noWs);
    expect(noWs.answerCallbackQuery).toHaveBeenCalled();

    mocks.listAllWorkspaceIds.mockReturnValue([1]);
    const missing = context({ callbackQuery: { data: "d1:e:1" } });
    await wiring.callback(missing);
    expect(missing.answerCallbackQuery).toHaveBeenCalled();

    mocks.inboxCallback.mockResolvedValue({
      alert: "alert",
      text: "doc",
      markup: { inline_keyboard: [] },
    });
    const inbox = context({ callbackQuery: { data: "d1:e:1" } });
    await wiring.callback(inbox);
    expect(inbox.answerCallbackQuery).toHaveBeenCalledWith({ text: "alert", show_alert: true });
    expect(inbox.editMessageText).toHaveBeenCalledWith("doc", {
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: [] },
    });

    mocks.insightCallback.mockResolvedValue({ text: "insight" });
    const insight = context({ callbackQuery: { data: "i1:d:1" } });
    await wiring.callback(insight);
    expect(insight.answerCallbackQuery).toHaveBeenCalledWith(undefined);
    expect(insight.editMessageText).toHaveBeenCalledWith("insight", {
      parse_mode: "HTML",
      reply_markup: expect.anything(),
    });

    mocks.insightCallback.mockResolvedValue({
      text: "same",
      markup: {},
    });
    const unchanged = context({ callbackQuery: { data: "i1:d:1" } });
    unchanged.editMessageText.mockRejectedValue(new Error("message is not modified"));
    await wiring.callback(unchanged);

    const broken = context({ callbackQuery: { data: "i1:d:1" } });
    broken.editMessageText.mockRejectedValue(new Error("network"));
    await expect(wiring.callback(broken)).rejects.toThrow("network");
  });

  it("handles categorize callbacks with and without a card", async () => {
    const wiring = boot()!;
    mocks.listAllWorkspaceIds.mockReturnValue([]);
    const noWs = context({ callbackQuery: { data: "c:a:1:2:0" } });
    await wiring.callback(noWs);
    expect(noWs.answerCallbackQuery).toHaveBeenCalled();
    expect(noWs.editMessageText).not.toHaveBeenCalled();

    mocks.listAllWorkspaceIds.mockReturnValue([1]);
    const noCard = context({ callbackQuery: { data: "c:a:1:2:0" } });
    await wiring.callback(noCard);
    expect(noCard.editMessageText).not.toHaveBeenCalled();

    mocks.categorizeAction.mockReturnValue({ text: "cat", markup: {} });
    const card = context({ callbackQuery: { data: "c:s:0" } });
    await wiring.callback(card);
    expect(card.editMessageText).toHaveBeenCalledWith("cat", {
      parse_mode: "HTML",
      reply_markup: {},
    });

    const unchanged = context({ callbackQuery: { data: "c:s:0" } });
    unchanged.editMessageText.mockRejectedValue(new Error("message is not modified"));
    await wiring.callback(unchanged);
  });

  it("handles sms callbacks with and without a workspace", async () => {
    const wiring = boot()!;
    mocks.listAllWorkspaceIds.mockReturnValue([]);
    const noWs = context({ callbackQuery: { data: "s:y:key" } });
    await wiring.callback(noWs);
    expect(noWs.answerCallbackQuery).toHaveBeenCalled();
    expect(noWs.editMessageText).not.toHaveBeenCalled();

    mocks.listAllWorkspaceIds.mockReturnValue([1]);
    const saved = context({ callbackQuery: { data: "s:n:key" } });
    await wiring.callback(saved);
    expect(saved.editMessageText).toHaveBeenCalledWith("saved");

    const unchanged = context({ callbackQuery: { data: "s:y:key" } });
    unchanged.editMessageText.mockRejectedValue(new Error("message is not modified"));
    await wiring.callback(unchanged);
  });

  it("answers unknown callback data", async () => {
    const wiring = boot()!;
    const unknown = context({ callbackQuery: { data: "unknown" } });
    await wiring.callback(unknown);
    expect(unknown.answerCallbackQuery).toHaveBeenCalledWith();
    expect(unknown.editMessageText).not.toHaveBeenCalled();
  });

  it("renders every menu tab and the generic menu command", async () => {
    const wiring = boot()!;
    for (const [cmd, expected] of [
      ["/today", "today"],
      ["/agenda", "agenda"],
      ["/coverage", "coverage"],
      ["/more", "more"],
    ]) {
      const ctx = context({ callbackQuery: { data: `m:${cmd}` } });
      await wiring.callback(ctx);
      expect(ctx.editMessageText).toHaveBeenCalledWith(expected, expect.anything());
    }

    mocks.listAllWorkspaceIds.mockReturnValue([]);
    for (const cmd of ["/today", "/agenda", "/coverage", "/more"]) {
      const ctx = context({ callbackQuery: { data: `m:${cmd}` } });
      await wiring.callback(ctx);
      expect(ctx.editMessageText).toHaveBeenCalled();
    }

    mocks.listAllWorkspaceIds.mockReturnValue([1]);
    const inbox = context({ callbackQuery: { data: "m:/inbox" } });
    await wiring.callback(inbox);
    expect(mocks.inboxListText).toHaveBeenCalled();
    expect(inbox.editMessageText).toHaveBeenCalledWith("inbox", expect.anything());

    mocks.listAllWorkspaceIds.mockReturnValue([]);
    const emptyInbox = context({ callbackQuery: { data: "m:/inbox" } });
    await wiring.callback(emptyInbox);
    expect(emptyInbox.editMessageText).toHaveBeenCalledWith("", expect.anything());
  });

  it("runs /sync from the menu and reports the first part", async () => {
    const wiring = boot()!;
    mocks.handleCommand.mockResolvedValue("done\nmore");
    mocks.splitMessage.mockReturnValue(["done", "more"]);
    const ctx = context({ callbackQuery: { data: "m:/sync" } });
    await wiring.callback(ctx);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: "מסנכרן…" });
    expect(ctx.editMessageText).toHaveBeenNthCalledWith(1, "⟳ מסנכרן…", expect.anything());
    expect(ctx.editMessageText).toHaveBeenLastCalledWith("done", expect.anything());
  });

  it("does not edit a menu card twice when the command has no answer", async () => {
    const wiring = boot()!;
    mocks.handleCommand.mockResolvedValue(null);
    const ctx = context({ callbackQuery: { data: "m:/sync" } });
    await wiring.callback(ctx);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith({ text: "מסנכרן…" });
    expect(ctx.editMessageText).toHaveBeenCalledTimes(1);
  });
});

describe("bot push helpers", () => {
  it("sends spend feedback in parts, or stays silent", async () => {
    mocks.getBotConfig.mockReturnValue({ chatId: chat, token: "t", username: null, code: null });
    globalThis.__pennyBot = undefined;
    await bot.sendSpendFeedback("2026-12-01");
    expect(mocks.spendFeedback).not.toHaveBeenCalled();

    const firstSend = vi.fn(async () => ({}));
    globalThis.__pennyBot = { api: { sendMessage: firstSend } } as never;
    mocks.listAllWorkspaceIds.mockReturnValue([]);
    await bot.sendSpendFeedback("2026-12-01");
    expect(mocks.spendFeedback).not.toHaveBeenCalled();

    mocks.listAllWorkspaceIds.mockReturnValue([1]);
    mocks.spendFeedback.mockReturnValue(null);
    await bot.sendSpendFeedback("2026-12-01");
    expect(firstSend).not.toHaveBeenCalled();

    const sendMessage = vi.fn(async () => ({}));
    globalThis.__pennyBot = { api: { sendMessage } } as never;
    mocks.spendFeedback.mockReturnValue("one\ntwo");
    mocks.splitMessage.mockReturnValue(["one", "two"]);
    await bot.sendSpendFeedback("2026-12-01");
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage).toHaveBeenLastCalledWith(chat, "two", expect.anything());
  });

  it("sends sync alerts with the right streak and no message when clean", async () => {
    mocks.getBotConfig.mockReturnValue({ chatId: chat, token: "t", username: null, code: null });
    globalThis.__pennyBot = undefined;
    await bot.sendSyncAlerts([]);
    expect(mocks.getDb).not.toHaveBeenCalled();

    const prev = { get: vi.fn() };
    const lastOk = { get: vi.fn() };
    const failed = { all: vi.fn() };
    mocks.getDb.mockReturnValue({
      prepare: vi.fn((sql: string) => {
        if (sql.includes("SELECT status FROM sync_runs")) return prev;
        if (sql.includes("status = 'completed'")) return lastOk;
        return failed;
      }),
    });
    const sendMessage = vi.fn(async () => ({}));
    globalThis.__pennyBot = { api: { sendMessage } } as never;

    prev.get.mockReturnValueOnce({ status: "failed" }).mockReturnValueOnce(undefined);
    lastOk.get.mockReturnValueOnce({ id: 1, at: "2026-12-04 10:00:00" }).mockReturnValueOnce(null);
    failed.all
      .mockReturnValueOnce([
        { id: 8, at: "2026-12-03 10:00:00" },
        { id: 9, at: "2026-12-03 11:00:00" },
      ])
      .mockReturnValueOnce([]);
    mocks.parseSyncError.mockReturnValueOnce({ key: undefined });

    await bot.sendSyncAlerts([
      {
        label: "",
        provider: "leumi",
        ok: false,
        errorMessage: "auth failed",
        credentialId: 1,
        syncRunId: 9,
      },
      { label: "Bank", provider: "hapoalim", ok: true, credentialId: 2 },
    ]);
    expect(mocks.parseSyncError).toHaveBeenCalledWith("auth failed");
    expect(sendMessage).toHaveBeenCalledWith(chat, "alert");

    prev.get.mockReturnValue({ status: "failed" });
    lastOk.get.mockReturnValue(undefined);
    failed.all.mockReturnValue([{ id: 5, at: "2026-12-05 10:00:00" }]);
    await bot.sendSyncAlerts([{ label: "Broken", provider: "p", ok: false, credentialId: 3 }]);

    mocks.syncAlert.mockReturnValue(null);
    sendMessage.mockClear();
    await bot.sendSyncAlerts([]);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("sends a pip briefing only when delivery is possible", async () => {
    mocks.getBotConfig.mockReturnValue({ chatId: chat, token: "t", username: null, code: null });
    globalThis.__pennyBot = undefined;
    await expect(bot.sendPipBriefing(1, "hello")).resolves.toBe(false);

    const sendMessage = vi.fn(async () => ({}));
    globalThis.__pennyBot = { api: { sendMessage } } as never;
    mocks.getBotConfig.mockReturnValue({ chatId: null, token: "t", username: null, code: null });
    await expect(bot.sendPipBriefing(1, "hello")).resolves.toBe(false);

    mocks.getBotConfig.mockReturnValue({ chatId: chat, token: "t", username: null, code: null });
    mocks.isKeyLocked.mockReturnValue(true);
    await expect(bot.sendPipBriefing(1, "hello")).resolves.toBe(false);

    mocks.isKeyLocked.mockReturnValue(false);
    await expect(bot.sendPipBriefing(1, "")).resolves.toBe(false);
    await expect(bot.sendPipBriefing(0, "hello")).resolves.toBe(false);

    mocks.inQuietHours.mockReturnValue(true);
    await expect(bot.sendPipBriefing(1, "hello")).resolves.toBe(false);

    mocks.inQuietHours.mockReturnValue(false);
    mocks.splitMessage.mockReturnValue(["one", "two"]);
    await expect(bot.sendPipBriefing(1, "hello")).resolves.toBe(true);
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it("restarts the bot and tolerates a stop failure", async () => {
    const stop = vi.fn(async () => {
      throw new Error("already stopped");
    });
    globalThis.__pennyBot = { stop } as never;
    mocks.getBotConfig.mockReturnValue({ token: null, chatId: null, username: null, code: null });
    await bot.restartBot();
    expect(stop).toHaveBeenCalled();
    expect(globalThis.__pennyBot).toBeUndefined();

    await bot.restartBot();
  });
});

describe("bot scheduled work", () => {
  it("schedules the update check and handles null, found and failed updates", async () => {
    const timeout = vi.spyOn(globalThis, "setTimeout");
    const interval = vi.spyOn(globalThis, "setInterval");
    const timer = { unref: vi.fn() };
    timeout.mockReturnValue(timer as never);
    interval.mockReturnValue(timer as never);

    globalThis.__pennyUpdateCheck = false;
    globalThis.__pennyDigest = true;
    mocks.updatesEnabled.mockReturnValue(false);
    boot();
    expect(mocks.createUpdateNotifier).not.toHaveBeenCalled();

    globalThis.__pennyBot = undefined;
    globalThis.__pennyUpdateCheck = false;
    globalThis.__pennyDigest = true;
    mocks.updatesEnabled.mockReturnValue(true);
    const notify = vi.fn(async () => undefined);
    mocks.createUpdateNotifier.mockReturnValue(notify);
    boot();
    expect(mocks.createUpdateNotifier).toHaveBeenCalledWith(expect.any(Function), "how");

    const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
    const send = mocks.createUpdateNotifier.mock.calls.at(-1)![0] as (
      text: string,
    ) => Promise<void>;
    const updateBot = holder.instances.at(-1)!;
    globalThis.__pennyBot = updateBot as never;
    mocks.getBotConfig.mockReturnValue({ token: "t", chatId: chat, username: null, code: null });
    await send("new version");
    expect(updateBot.api.sendMessage).toHaveBeenCalledWith(chat, "new version");
    mocks.getBotConfig.mockReturnValue({ token: "t", chatId: null, username: null, code: null });
    await send("no chat");
    globalThis.__pennyBot = undefined;
    mocks.getBotConfig.mockReturnValue({ token: "t", chatId: chat, username: null, code: null });
    await send("no bot");

    const run = timeout.mock.calls.find((call) => call[1] === 60_000)?.[0] as () => void;
    mocks.latestUpdate.mockResolvedValue(null);
    run();
    await flush();
    expect(notify).not.toHaveBeenCalled();

    mocks.latestUpdate.mockResolvedValue({ current: "1.0.0", latest: "1.1.0" });
    run();
    await flush();
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ latest: "1.1.0" }));

    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failing = vi.fn().mockRejectedValue(new Error("update send failed"));
    mocks.createUpdateNotifier.mockReturnValue(failing);
    globalThis.__pennyBot = undefined;
    globalThis.__pennyUpdateCheck = false;
    globalThis.__pennyDigest = true;
    boot();
    const failingRun = timeout.mock.calls
      .filter((call) => call[1] === 60_000)
      .at(-1)?.[0] as () => void;
    mocks.latestUpdate.mockResolvedValue({ current: "1.0.0", latest: "1.2.0" });
    failingRun();
    await flush();
    expect(failing).toHaveBeenCalled();
    expect(mocks.latestUpdate).toHaveBeenCalled();
    expect(mocks.redactError).toHaveBeenCalledWith(expect.any(Error));
    expect(error).toHaveBeenCalledWith("[update]", expect.stringContaining("update send failed"));
  });

  it("runs the digest interval and bill reminders with every due-day label", async () => {
    const interval = vi.spyOn(globalThis, "setInterval");
    const timer = { unref: vi.fn() };
    interval.mockReturnValue(timer as never);
    globalThis.__pennyDigest = false;
    globalThis.__pennyUpdateCheck = true;
    mocks.getBotConfig.mockReturnValue({ chatId: chat, token: "t", username: null, code: null });

    const wiring = boot()!;
    const tick = interval.mock.calls.find(
      (call) => call[1] === 900_000,
    )?.[0] as () => Promise<void>;

    globalThis.__pennyBot = wiring.instance as never;
    mocks.pendingToSend.mockReturnValue({
      send: [
        { name: "A", amount: 12.6, daysLeft: 0 },
        { name: "B", amount: 5, daysLeft: 1 },
        { name: "C", amount: 1, daysLeft: 3 },
      ],
      keep: ["A"],
    });
    mocks.getGlobalSetting.mockReturnValue('[1,"x"]');
    await tick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.sendScheduledDigest).toHaveBeenCalled();
    expect(wiring.instance.api.sendMessage).toHaveBeenCalledWith(
      chat,
      expect.stringContaining("היום"),
    );
    expect(wiring.instance.api.sendMessage.mock.calls[0][1]).toContain("מחר");
    expect(wiring.instance.api.sendMessage.mock.calls[0][1]).toContain("בעוד 3 ימים");
    expect(mocks.setGlobalSetting).toHaveBeenCalled();

    mocks.getHideAmounts.mockReturnValue(true);
    await tick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(wiring.instance.api.sendMessage.mock.calls.at(-1)![1]).not.toContain("₪");

    mocks.getHideAmounts.mockReturnValue(false);
    mocks.getGlobalSetting.mockReturnValue("{bad json");
    mocks.pendingToSend.mockReturnValue({ send: [], keep: [] });
    await tick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.setGlobalSetting).toHaveBeenCalled();

    mocks.getGlobalSetting.mockReturnValue("{}");
    await tick();
    await new Promise((resolve) => setTimeout(resolve, 0));

    mocks.getGlobalSetting.mockReturnValue(null);
    await tick();
    await new Promise((resolve) => setTimeout(resolve, 0));

    delete globalThis.__pennyBot;
    await tick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.sendScheduledDigest).toHaveBeenCalledTimes(5);
  });

  it("does not send bill reminders when locked, unlinked or without a workspace", async () => {
    const interval = vi.spyOn(globalThis, "setInterval");
    const timer = { unref: vi.fn() };
    interval.mockReturnValue(timer as never);
    globalThis.__pennyDigest = false;
    globalThis.__pennyUpdateCheck = true;
    boot();
    const tick = interval.mock.calls.find(
      (call) => call[1] === 900_000,
    )?.[0] as () => Promise<void>;

    globalThis.__pennyBot = { api: { sendMessage: vi.fn() } } as never;
    mocks.isKeyLocked.mockReturnValue(true);
    await tick();

    mocks.isKeyLocked.mockReturnValue(false);
    mocks.getBotConfig.mockReturnValue({ chatId: null, token: "t", username: null, code: null });
    await tick();

    mocks.getBotConfig.mockReturnValue({ chatId: chat, token: "t", username: null, code: null });
    mocks.listAllWorkspaceIds.mockReturnValue([]);
    await tick();
    expect(mocks.pendingToSend).not.toHaveBeenCalled();
  });

  it("logs failures from the scheduled digest and bill reminder senders", async () => {
    const interval = vi.spyOn(globalThis, "setInterval");
    const timer = { unref: vi.fn() };
    interval.mockReturnValue(timer as never);
    globalThis.__pennyDigest = false;
    globalThis.__pennyUpdateCheck = true;
    const wiring = boot()!;
    const tick = interval.mock.calls.find((call) => call[1] === 900_000)?.[0] as () => void;
    const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    globalThis.__pennyBot = wiring.instance as never;

    mocks.sendScheduledDigest.mockRejectedValueOnce(new Error("digest send failed"));
    tick();
    await flush();
    expect(error).toHaveBeenCalledWith("[digest]", expect.stringContaining("digest send failed"));

    mocks.sendScheduledDigest.mockResolvedValue(undefined);
    mocks.pendingToSend.mockImplementationOnce(() => {
      throw new Error("bills failed");
    });
    tick();
    await flush();
    expect(error).toHaveBeenCalledWith("[bills]", expect.stringContaining("bills failed"));
  });
});
