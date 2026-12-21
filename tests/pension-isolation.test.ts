import { afterEach, beforeEach, describe, expect, it } from "vitest";
import path from "node:path";
import {
  pensionIsolationMode,
  probePensionWorker,
  scrapePensionIsolated,
} from "@/server/pension/isolate";

const STUB = path.resolve(process.cwd(), "tests", "fixtures", "pension-worker-stub.mjs");
const job = (fundId: string) => ({
  fundId: fundId as never,
  credentials: { password: "secret-123" },
  connectionId: "7",
});

const saved = { ...process.env };
beforeEach(() => {
  process.env.PENNY_PENSION_ISOLATION = "required";
  process.env.PENNY_PENSION_WORKER = STUB;
  process.env.PENNY_TEST_SECRET = "very-secret-env-value";
  delete process.env.PENNY_PENSION_TIMEOUT_MS;
  delete process.env.PENNY_PENSION_MAX_OUTPUT;
});
afterEach(() => {
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, saved);
});

describe("pension scraper isolation", () => {
  it("maps the isolation mode from the pension or shared setting", () => {
    const savedMode = process.env.PENNY_PENSION_ISOLATION;
    const savedShared = process.env.PENNY_SCRAPER_ISOLATION;
    delete process.env.PENNY_PENSION_ISOLATION;
    delete process.env.PENNY_SCRAPER_ISOLATION;
    expect(pensionIsolationMode()).toBe("on");
    process.env.PENNY_PENSION_ISOLATION = savedMode;
    process.env.PENNY_SCRAPER_ISOLATION = savedShared;
    expect(pensionIsolationMode("off")).toBe("off");
    expect(pensionIsolationMode("on")).toBe("on");
    expect(pensionIsolationMode("required")).toBe("required");
    expect(pensionIsolationMode("nonsense")).toBe("on");
  });

  it("bridges progress, OTP, session cookies and the result", async () => {
    const progress: string[] = [];
    const savedCookies: unknown[] = [];
    const result = await scrapePensionIsolated(job("ok"), {
      onProgress: (message) => progress.push(message),
      onOtpNeeded: async () => "123456",
      session: {
        load: async () => [{ cookie: "saved" }],
        save: async (_id, cookies) => {
          savedCookies.push(...cookies);
        },
      },
    });
    expect(result.success).toBe(true);
    expect(result.accounts[0]?.label).toBe('[{"cookie":"saved"}]:123456');
    // The child gets a minimal environment: arbitrary app secrets never reach it.
    expect(progress).toEqual(["start:clean"]);
    expect(savedCookies).toEqual([{ token: "123456" }]);
  });

  it("redacts credentials from a worker failure", async () => {
    const result = await scrapePensionIsolated(job("fail"));
    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("stub failure");
    expect(result.errorMessage).not.toContain("secret-123");
  });

  it("fails when the worker exits without a result", async () => {
    const result = await scrapePensionIsolated(job("crash"));
    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("did not return a result");
  });

  it("fails when the worker returns an empty result", async () => {
    const result = await scrapePensionIsolated(job("empty"));
    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("returned an empty result");
  });

  it("reports a missing worker during the probe instead of spawning it", async () => {
    process.env.PENNY_PENSION_WORKER = path.join(process.cwd(), "missing-pension-worker.mjs");
    expect(await probePensionWorker()).toBe(false);
  });

  it("kills a hung worker at the wall clock", async () => {
    const started = Date.now();
    const result = await scrapePensionIsolated(job("hang"), { timeoutMs: 500 });
    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("did not finish in time");
    expect(Date.now() - started).toBeLessThan(10_000);
  });

  it("stops a worker that writes too much", async () => {
    process.env.PENNY_PENSION_MAX_OUTPUT = "1024";
    const result = await scrapePensionIsolated(job("huge"));
    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("more data than allowed");
  });

  it("fails closed when the worker is missing in required mode", async () => {
    process.env.PENNY_PENSION_WORKER = path.join(process.cwd(), "missing-pension-worker.mjs");
    await expect(scrapePensionIsolated(job("ok"))).rejects.toThrow(/worker or loader is missing/);
  });

  it("falls back in-process when the worker is missing in on mode", async () => {
    process.env.PENNY_PENSION_ISOLATION = "on";
    process.env.PENNY_PENSION_WORKER = path.join(process.cwd(), "missing-pension-worker.mjs");
    await expect(
      scrapePensionIsolated({
        fundId: "unknown-fund" as never,
        credentials: {},
        connectionId: "7",
      }),
    ).rejects.toThrow();
  });

  it("imports the real pension scraper graph through the loader", async () => {
    delete process.env.PENNY_PENSION_WORKER;
    expect(await probePensionWorker()).toBe(true);
  }, 60_000);
});
