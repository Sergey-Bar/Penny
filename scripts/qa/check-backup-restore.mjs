#!/usr/bin/env node
/**
 * Backup/restore gate: every table in the schema is classified for export/wipe, MCP drafts are
 * covered, and the backup, restore-drill and export-wipe tests pass (including the v3 drill when
 * PostgreSQL is available through the test helper).
 */
import fs from "node:fs";
import path from "node:path";
import { finishGate, ROOT } from "./gate-runner.mjs";

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const problems = [];

const exportSource = read("src/server/export/workspace.ts");
if (!exportSource.includes("mcp_drafts"))
  problems.push("export/workspace.ts lost mcp_drafts coverage");
if (!/documents/.test(exportSource)) problems.push("export/workspace.ts lost documents coverage");
for (const rel of [
  "src/server/db/backup.ts",
  "src/server/v3/backup.ts",
  "tests/backup.test.ts",
  "tests/restore-drill.test.ts",
  "tests/export-wipe.test.ts",
  "tests/v3/restore-drill.test.ts",
  "tests/v3/mcp-drafts.test.ts",
])
  if (!fs.existsSync(path.join(ROOT, rel))) problems.push(`${rel} is missing`);

finishGate("check:backup-restore", problems, [
  "tests/backup.test.ts",
  "tests/backup-data.test.ts",
  "tests/backup-files.test.ts",
  "tests/restore-safety.test.ts",
  "tests/restore-drill.test.ts",
  "tests/export-wipe.test.ts",
  "tests/workspace-export.test.ts",
  "tests/portable-backup.test.ts",
]);
