import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const answerForTelegram = vi.hoisted(() => vi.fn(async () => "answer"));
vi.mock("@/server/bot/ask", () => ({ answerForTelegram, findForTelegram: vi.fn() }));

let commands: typeof import("@/server/bot/commands");

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-bot-ask-hide-"));
  commands = await import("@/server/bot/commands");
});

const deps = { workspaceId: 1, today: "2026-11-30", runSync: async () => "ok" };

describe("/ask", () => {
  it("passes the hide-amounts switch to the answer", async () => {
    await commands.handleCommand(
      "/ask how much",
      1,
      { chatId: 1, billingDay: 15, hideAmounts: true },
      deps,
    );
    expect(answerForTelegram).toHaveBeenLastCalledWith(1, "how much", true);
    await commands.handleCommand("/ask how much", 1, { chatId: 1, billingDay: 15 }, deps);
    expect(answerForTelegram).toHaveBeenLastCalledWith(1, "how much", false);
  });
});
