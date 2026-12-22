import { spawnSync } from "node:child_process";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..", "..");

/** Run a set of test files in one Vitest project; returns the exit status (0 = passed). */
export function runVitest(files, project = "unit") {
  const run = spawnSync(
    process.execPath,
    [path.join(ROOT, "node_modules/vitest/vitest.mjs"), "run", "--project", project, ...files],
    { cwd: ROOT, stdio: "inherit", env: { ...process.env, FORCE_COLOR: "0" } },
  );
  return run.status ?? 1;
}

export function finishGate(name, problems, testFiles, project = "unit") {
  if (problems.length) {
    for (const problem of problems) console.error(`${name}: ${problem}`);
    console.error(`${name}: ${problems.length} problem(s).`);
    process.exit(1);
  }
  const status = runVitest(testFiles, project);
  if (status !== 0) {
    console.error(`${name}: regression tests failed`);
    process.exit(status);
  }
  console.log(
    `${name}: ${problems.length === 0 ? "static checks and " : ""}${testFiles.length} regression test file(s) pass.`,
  );
}
