import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  buildCoachDigest: vi.fn(),
  digestKindDue: vi.fn(),
  getWorkspaceSetting: vi.fn(),
  setWorkspaceSetting: vi.fn(),
  getAppSettings: vi.fn(),
  isKeyLocked: vi.fn(),
  splitMessage: vi.fn(),
  todayCard: vi.fn(),
  agendaCard: vi.fn(),
  coverageCard: vi.fn(),
  menuTabs: vi.fn(),
  getHideAmounts: vi.fn(),
  botLocale: vi.fn(),
  txt: vi.fn(),
}));

vi.mock("@/server/coach/digest", () => ({ buildCoachDigest: mocks.buildCoachDigest }));
vi.mock("@/lib/digest-schedule", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/digest-schedule")>()),
  digestKindDue: mocks.digestKindDue,
}));
vi.mock("@/server/db/queries/settings", () => ({
  getWorkspaceSetting: mocks.getWorkspaceSetting,
  setWorkspaceSetting: mocks.setWorkspaceSetting,
  getAppSettings: mocks.getAppSettings,
}));
vi.mock("@/server/lib/encryption", () => ({ isKeyLocked: mocks.isKeyLocked }));
vi.mock("@/server/bot/commands", () => ({ splitMessage: mocks.splitMessage }));
vi.mock("@/server/bot/today", () => ({
  todayCard: mocks.todayCard,
  agendaCard: mocks.agendaCard,
  coverageCard: mocks.coverageCard,
  menuTabs: mocks.menuTabs,
}));
vi.mock("@/server/bot/config", () => ({ getHideAmounts: mocks.getHideAmounts }));
vi.mock("@/server/bot/format", () => ({
  botLocale: mocks.botLocale,
  txt: mocks.txt,
}));

import { getDigestSettings, sendScheduledDigest, setDigestSettings } from "@/server/bot/digest";

const action = {
  key: "k",
  title: "Act",
  why: "Because",
  impactIls: null,
  confidence: 0.8,
  evidence: [],
  href: null,
};

const digest = (overrides: Record<string, unknown> = {}) => ({
  today: "2026-12-01",
  nextAction: action,
  overdue: [],
  agenda: [],
  inboxCount: 0,
  coverage: { score: 90, complete: true, missing: [] },
  coverageGaps: [],
  businessTasks: [],
  ...overrides,
});

const bot = () => ({ api: { sendMessage: vi.fn().mockResolvedValue({}) } });

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.isKeyLocked.mockReturnValue(false);
  mocks.getAppSettings.mockReturnValue({
    notifyQuietEnabled: false,
    notifyQuietStart: "22:00",
    notifyQuietEnd: "07:00",
  });
  mocks.getWorkspaceSetting.mockReturnValue(null);
  mocks.digestKindDue.mockReturnValue(null);
  mocks.buildCoachDigest.mockResolvedValue(digest());
  mocks.splitMessage.mockReturnValue(["part"]);
  mocks.todayCard.mockReturnValue({ text: "CARD" });
  mocks.agendaCard.mockReturnValue({ text: "AGENDA" });
  mocks.coverageCard.mockReturnValue({ text: "COVERAGE" });
  mocks.menuTabs.mockReturnValue({ inline_keyboard: [["menu"]] });
  mocks.getHideAmounts.mockReturnValue(false);
  mocks.botLocale.mockReturnValue("en");
  mocks.txt.mockImplementation((_locale: string, he: string, en: string) => en ?? he);
});

describe("digest settings fallbacks", () => {
  it("uses defaults when nothing is stored, or when the stored JSON is corrupt", () => {
    expect(getDigestSettings(1).daily.enabled).toBe(true);
    mocks.getWorkspaceSetting.mockReturnValue("{");
    expect(getDigestSettings(1).weekly.enabled).toBe(true);
  });

  it("parses a stored setting and persists a normalised one", () => {
    mocks.getWorkspaceSetting.mockReturnValue(
      JSON.stringify({ daily: { enabled: false, time: "08:30" }, weekly: { enabled: false } }),
    );
    expect(getDigestSettings(1).daily).toEqual({ enabled: false, time: "08:30" });

    const saved = setDigestSettings(4, {
      daily: { enabled: false, time: "08:30" },
      weekly: { enabled: false, weekday: 2, time: "11:00" },
    });
    expect(mocks.setWorkspaceSetting).toHaveBeenCalledWith(
      4,
      "telegram_digest",
      JSON.stringify(saved),
    );
    expect(saved.weekly.weekday).toBe(2);
  });
});

describe("scheduled digest branches", () => {
  it("does nothing while the key is locked", async () => {
    mocks.isKeyLocked.mockReturnValue(true);
    const target = bot();
    await sendScheduledDigest(target as never, 42, 1);
    expect(mocks.buildCoachDigest).not.toHaveBeenCalled();
    expect(target.api.sendMessage).not.toHaveBeenCalled();
  });

  it("does nothing when no digest kind is due", async () => {
    const target = bot();
    await sendScheduledDigest(target as never, 42, 1);
    expect(mocks.buildCoachDigest).not.toHaveBeenCalled();
  });

  it("sends a daily card with the daily header and records the day", async () => {
    mocks.digestKindDue.mockReturnValue("daily");
    const target = bot();
    await sendScheduledDigest(target as never, 42, 1);
    expect(mocks.buildCoachDigest).toHaveBeenCalledWith(1, expect.any(String), 7);
    expect(mocks.splitMessage).toHaveBeenCalledWith(expect.stringContaining("Today's action"));
    expect(target.api.sendMessage).toHaveBeenCalledWith(42, "part", {
      parse_mode: "HTML",
      reply_markup: mocks.menuTabs.mock.results[0]?.value,
    });
    expect(mocks.setWorkspaceSetting).toHaveBeenCalledWith(
      1,
      "telegram_digest_sent_daily",
      expect.any(String),
    );
  });

  it("does not send an empty daily card", async () => {
    mocks.digestKindDue.mockReturnValue("daily");
    mocks.buildCoachDigest.mockResolvedValue(
      digest({ nextAction: null, inboxCount: 0, overdue: [] }),
    );
    const target = bot();
    await sendScheduledDigest(target as never, 42, 1);
    expect(target.api.sendMessage).not.toHaveBeenCalled();
    expect(mocks.setWorkspaceSetting).not.toHaveBeenCalled();
  });

  it("sends a weekly review across parts with and without a due date", async () => {
    mocks.digestKindDue.mockReturnValue("weekly");
    mocks.buildCoachDigest.mockResolvedValue(
      digest({
        businessTasks: [
          { title: "VAT", due: "2026-01-15" },
          { title: "Report", due: null },
        ],
      }),
    );
    mocks.splitMessage.mockReturnValue(["first", "second"]);
    const target = bot();
    await sendScheduledDigest(target as never, 42, 1);

    expect(mocks.buildCoachDigest).toHaveBeenCalledWith(1, expect.any(String), 30);
    const text = mocks.splitMessage.mock.calls[0][0] as string;
    expect(text).toContain("Weekly review");
    expect(text).toContain("Business");
    expect(text).toContain("VAT · 2026-01-15");
    expect(text).toContain("Report");
    expect(text).not.toContain("Report · ");
    expect(target.api.sendMessage).toHaveBeenCalledTimes(2);
    expect(target.api.sendMessage.mock.calls[0][2].reply_markup).toBeUndefined();
    expect(target.api.sendMessage.mock.calls[1][2].reply_markup).toBe(
      mocks.menuTabs.mock.results[0].value,
    );
    expect(mocks.setWorkspaceSetting).toHaveBeenCalledWith(
      1,
      "telegram_digest_sent_weekly",
      expect.any(String),
    );
  });

  it("logs and stops when Telegram rejects a part", async () => {
    mocks.digestKindDue.mockReturnValue("daily");
    const target = bot();
    target.api.sendMessage.mockRejectedValue(new Error("network"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(sendScheduledDigest(target as never, 42, 1)).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
