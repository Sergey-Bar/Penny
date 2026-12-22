import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const scrapePension = vi.hoisted(() => vi.fn());
vi.mock("israeli-pension-scrapers", () => ({ scrapePension }));

import { scrapePensionInProcess } from "@/server/pension/scrape";

const dirs: string[] = [];
const originalData = process.env.PENNY_DATA_DIR;
const originalDebug = process.env.PENNY_PENSION_DEBUG;

afterEach(() => {
  process.env.PENNY_DATA_DIR = originalData;
  process.env.PENNY_PENSION_DEBUG = originalDebug;
  vi.unstubAllEnvs();
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("pension in-process scraper", () => {
  it("opts into error screenshots in an owner-only folder only when debug is explicitly true", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-pension-debug-"));
    dirs.push(dir);
    process.env.PENNY_DATA_DIR = dir;
    process.env.PENNY_PENSION_DEBUG = "true";
    scrapePension.mockResolvedValue({ success: true, accounts: [] });
    const args = {
      fundId: "meitav",
      credentials: { username: "u", password: "p" },
      headless: true,
    };
    const outcome = await scrapePensionInProcess("meitav", args as never);
    expect(outcome.success).toBe(true);
    const passed = scrapePension.mock.calls.at(-1)?.[0] as { screenshotPath?: string };
    expect(passed.screenshotPath).toBe(path.join(dir, "pension-debug", "meitav-error.png"));
    expect(fs.existsSync(path.join(dir, "pension-debug"))).toBe(true);

    delete process.env.PENNY_PENSION_DEBUG;
    await scrapePensionInProcess("meitav", args as never);
    expect(fs.existsSync(path.join(dir, "pension-debug"))).toBe(false);
  });

  it("routes custom scraper funds to the custom implementation", async () => {
    vi.doMock("@/server/pension/custom-scrapers", () => ({
      scrapeCustom: vi.fn(async (fund: string) => ({ success: true, accounts: [], fund })),
    }));
    const outcome = await scrapePensionInProcess("harel", {
      credentials: { username: "u", password: "p" },
      headless: true,
    } as never);
    expect(outcome.success).toBe(true);
    vi.doUnmock("@/server/pension/custom-scrapers");
  });
});
