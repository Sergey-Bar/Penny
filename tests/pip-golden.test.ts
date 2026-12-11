import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runPlannerEval } from "@/server/pip/eval";

describe("Pip golden planner suite", () => {
  it("runs at least 30 tasks with 100% selection and publishes the report", () => {
    const report = runPlannerEval(1);

    fs.mkdirSync(path.join("qa", "reports"), { recursive: true });
    fs.writeFileSync(
      path.join("qa", "reports", "pip-eval.json"),
      `${JSON.stringify(report, null, 2)}\n`,
    );

    expect(report.total).toBeGreaterThanOrEqual(30);
    expect(report.failed).toBe(0);
    expect(report.passed).toBe(report.total);
  });
});
