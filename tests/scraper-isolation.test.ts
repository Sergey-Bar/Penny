import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import path from "node:path";
import {
  probeScraperWorker,
  scrapeBankIsolated,
  scraperIsolationMode,
} from "@/server/scrapers/isolate";
import type { BankProvider } from "@/lib/types";

const STUB = path.resolve(process.cwd(), "tests", "fixtures", "scraper-worker-stub.mjs");
const job = (provider: string) => ({
  workspaceId: 1,
  provider: provider as BankProvider,
  credentials: { password: "secret" },
  startDate: new Date("2026-12-01T00:00:00Z"),
});

const saved = { ...process.env };
beforeEach(() => {
  process.env.PENNY_SCRAPER_ISOLATION = "required";
  process.env.PENNY_SCRAPER_WORKER = STUB;
  delete process.env.PENNY_SCRAPER_TIMEOUT_MS;
  delete process.env.PENNY_SCRAPER_MAX_OUTPUT;
});
afterEach(() => {
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, saved);
});

describe("scraper isolation", () => {
  it("forwards only the explicit Chromium sandbox preference", async () => {
    process.env.PRIVATE_CANARY = "synthetic";
    delete process.env.PENNY_DISABLE_CHROMIUM_SANDBOX;
    const normal = await scrapeBankIsolated(job("env"));
    expect(normal).toMatchObject({ success: true, warning: "unset" });
    process.env.PENNY_DISABLE_CHROMIUM_SANDBOX = "1";
    const docker = await scrapeBankIsolated(job("env"));
    expect(docker).toMatchObject({ success: true, warning: "1" });
  });

  it("maps the isolation mode", () => {
    const savedMode = process.env.PENNY_SCRAPER_ISOLATION;
    delete process.env.PENNY_SCRAPER_ISOLATION;
    expect(scraperIsolationMode()).toBe("on");
    process.env.PENNY_SCRAPER_ISOLATION = savedMode;
    expect(scraperIsolationMode("off")).toBe("off");
    expect(scraperIsolationMode("required")).toBe("required");
    expect(scraperIsolationMode("nonsense")).toBe("on");
  });

  it("returns the worker result on success", async () => {
    const result = await scrapeBankIsolated(job("ok"));
    expect(result).toMatchObject({ success: true, warning: "stub" });
    expect(result.accounts).toHaveLength(1);
  });

  it("passes a worker failure and its retryable flag", async () => {
    const result = await scrapeBankIsolated(job("fail"));
    expect(result.success).toBe(false);
    expect(result.errorMessage).toBe("stub failure");
    expect(result.retryable).toBe(true);
  });

  it("fails when the worker exits without a result", async () => {
    const result = await scrapeBankIsolated(job("crash"));
    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("did not return a result");
  });

  it("kills a cancelled worker through AbortSignal", async () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 50);
    const started = Date.now();
    const result = await scrapeBankIsolated({ ...job("hang"), signal: controller.signal });
    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("cancelled");
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it("kills a hung worker at the wall clock", async () => {
    process.env.PENNY_SCRAPER_TIMEOUT_MS = "500";
    const started = Date.now();
    const result = await scrapeBankIsolated(job("hang"));
    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("did not finish in time");
    expect(Date.now() - started).toBeLessThan(10_000);
  });

  it("falls back to child.kill when the group kill fails", async () => {
    process.env.PENNY_SCRAPER_TIMEOUT_MS = "500";
    const spy = vi.spyOn(process, "kill").mockImplementation(() => {
      throw new Error("ESRCH");
    });
    try {
      const result = await scrapeBankIsolated(job("hang"));
      expect(result.success).toBe(false);
      expect(result.errorMessage).toContain("did not finish in time");
      // Windows kills the tree with taskkill instead of a POSIX process group.
      if (process.platform !== "win32") expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it("stops a worker that writes too much", async () => {
    process.env.PENNY_SCRAPER_MAX_OUTPUT = "1024";
    const result = await scrapeBankIsolated(job("huge"));
    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("more data than allowed");
  });

  it("runs in-process when isolation is off", async () => {
    process.env.PENNY_SCRAPER_ISOLATION = "off";
    const result = await scrapeBankIsolated(job("ok"));
    expect(result.errorMessage).toContain("Unsupported provider");
  });

  it("falls back in-process when the worker is missing in on mode", async () => {
    process.env.PENNY_SCRAPER_ISOLATION = "on";
    process.env.PENNY_SCRAPER_WORKER = path.join(process.cwd(), "missing-scraper-worker.mjs");
    const result = await scrapeBankIsolated(job("ok"));
    expect(result.errorMessage).toContain("Unsupported provider");
  });

  it("fails closed when the worker is missing in required mode", async () => {
    process.env.PENNY_SCRAPER_WORKER = path.join(process.cwd(), "missing-scraper-worker.mjs");
    await expect(scrapeBankIsolated(job("ok"))).rejects.toThrow(/worker or loader is missing/);
  });

  it("imports the real scraper graph through the loader", async () => {
    delete process.env.PENNY_SCRAPER_WORKER;
    expect(await probeScraperWorker()).toBe(true);
  }, 60_000);
});
