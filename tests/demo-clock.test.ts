import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

// scripts/demo-clock.cjs pins "today" for the demo only (PENNY_DEMO_NOW, used by scripts/capture-site-shots.mjs).
const CLOCK = path.join(process.cwd(), "scripts", "demo-clock.cjs");
const probe = (env: Record<string, string>) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--require",
        CLOCK,
        "-e",
        "console.log(JSON.stringify([new Date().toISOString().slice(0, 10), new Date(Date.now()).toISOString().slice(0, 10), new Date(2020, 0, 2).getFullYear(), new Date() instanceof Date]))",
      ],
      { env: { ...process.env, PENNY_DEMO: "", PENNY_DEMO_NOW: "", ...env }, encoding: "utf8" },
    ),
  ) as [string, string, number, boolean];

describe("demo clock", () => {
  it("pins today in demo mode and leaves explicit dates alone", () => {
    expect(probe({ PENNY_DEMO: "1", PENNY_DEMO_NOW: "2026-12-18" })).toEqual([
      "2026-12-18",
      "2026-12-18",
      2020,
      true,
    ]);
  });

  it("does nothing outside demo mode or without a valid day", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(probe({ PENNY_DEMO_NOW: "2026-12-18" })[0]).toBe(today);
    expect(probe({ PENNY_DEMO: "1", PENNY_DEMO_NOW: "18/12/2026" })[0]).toBe(today);
  });
});
