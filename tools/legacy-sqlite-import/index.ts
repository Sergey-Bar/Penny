#!/usr/bin/env tsx
import path from "node:path";
import { UpgradeRunner } from "../../packages/db/src/upgrade/runner";
import { LEGACY_IMPORT_USAGE, parseLegacyImportArgs } from "./args";

async function main(): Promise<void> {
  const parsed = parseLegacyImportArgs(process.argv.slice(2));
  if (parsed.help) {
    console.log(LEGACY_IMPORT_USAGE);
    return;
  }
  if (parsed.errors.length > 0 || !parsed.options) {
    for (const error of parsed.errors) console.error(`legacy-import: ${error}`);
    console.error(LEGACY_IMPORT_USAGE);
    process.exitCode = 2;
    return;
  }
  const options = parsed.options;
  const runner = new UpgradeRunner({
    sourcePath: path.resolve(options.source ?? ""),
    sourceKey: process.env.PENNY_SQLITE_KEY,
    targetUrl: options.target ?? "",
    backupDir: path.resolve(options.backupDir),
    stateDir: path.resolve(options.stateDir),
    mode: options.mode === "live" ? "live" : "dry-run",
    hooks: {
      log: (line) => console.info(`[legacy-import] ${line}`),
    },
  });
  try {
    let state;
    if (options.rollback) {
      state = await runner.rollback();
    } else if (
      runner.state.status === "failed" &&
      runner.state.resumeAvailable &&
      !options.verifyOnly
    ) {
      state = await runner.resume();
    } else {
      state = await runner.start();
    }
    console.log(
      JSON.stringify(
        {
          phase: state.phase,
          status: state.status,
          mode: options.mode,
          counts: state.report?.counts ?? null,
          rowsCopied: state.progress?.rowsCopied ?? 0,
          rowsTotal: state.progress?.rowsTotal ?? 0,
          backup: state.backup?.path ?? null,
          error: state.error ? { code: state.error.code, message: state.error.message } : null,
          resumeAvailable: state.resumeAvailable === true,
          rollbackAvailable: state.rollbackAvailable === true,
        },
        null,
        2,
      ),
    );
    if (state.error && !(options.verifyOnly && state.error.code === "VERIFY_MISMATCH")) {
      process.exitCode = 1;
    }
  } finally {
    await runner.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
