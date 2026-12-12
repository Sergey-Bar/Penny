#!/usr/bin/env node
/**
 * Shared runner for a gate whose proof is a vitest file. The gate reads the machine report, so a
 * missing, skipped or red test fails the gate instead of being hidden by console output.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export function runVitestGate({ root, kind, file, project = "unit", minTests, describe = kind }) {
  const files = Array.isArray(file) ? file : [file];
  const outDir = path.join(root, "qa", "reports");
  const rawFile = path.join(outDir, `${kind}.raw.json`);
  const summaryFile = path.join(outDir, `${kind}.json`);
  fs.mkdirSync(outDir, { recursive: true });

  const vitest = path.join(root, "node_modules", "vitest", "vitest.mjs");
  if (!fs.existsSync(vitest)) return { ok: false, message: "vitest is not installed" };

  const run = spawnSync(
    process.execPath,
    [vitest, "run", ...files, "--project", project, "--reporter=json", `--outputFile=${rawFile}`],
    { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
  );

  if (!fs.existsSync(rawFile)) {
    return {
      ok: false,
      message: "vitest did not write a report",
      stderr: run.stderr,
    };
  }

  let report;
  try {
    report = JSON.parse(fs.readFileSync(rawFile, "utf8"));
  } catch (error) {
    return { ok: false, message: `cannot parse the vitest report: ${error.message}` };
  }

  const normalized = (value) => String(value ?? "").replace(/\\/g, "/");
  const inFile = (report.testResults ?? []).filter((row) =>
    files.some((name) => normalized(row.name).endsWith(name)),
  );
  const tests = inFile.flatMap((row) => row.assertionResults ?? []);
  const passed = tests.filter((row) => row.status === "passed").length;
  const failed = tests.filter((row) => row.status === "failed");
  const skipped = tests.filter((row) => row.status === "skipped" || row.status === "pending");

  const failures = [];
  if (!inFile.length) failures.push(`${files.join(", ")} did not run`);
  if (tests.length < minTests) failures.push(`${tests.length} checks, minimum ${minTests}`);
  if (failed.length) failures.push(`${failed.length} check(s) failed`);
  if (skipped.length) failures.push(`${skipped.length} check(s) skipped or pending`);
  if (run.status !== 0) failures.push(`vitest exited with ${run.status ?? "no status"}`);

  const summary = {
    version: 1,
    kind,
    generatedAt: new Date().toISOString(),
    file,
    minimumChecks: minTests,
    total: tests.length,
    passed,
    failed: failed.map((row) => row.fullName ?? row.title),
    skipped: skipped.map((row) => row.fullName ?? row.title),
    ok: failures.length === 0,
    failures,
  };
  fs.writeFileSync(summaryFile, `${JSON.stringify(summary, null, 2)}\n`);

  if (failures.length) {
    return { ok: false, message: failures.join("; "), stderr: run.stderr };
  }
  return { ok: true, message: `${describe}: ${passed}/${tests.length} checks passed` };
}
