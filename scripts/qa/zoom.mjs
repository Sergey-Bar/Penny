#!/usr/bin/env node
/** Run the 200% zoom reflow sweep on the 40 release routes. */
import { spawnSync } from "node:child_process";

const result = spawnSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["playwright", "test", "--project=desktop-zoom"],
  {
    stdio: "inherit",
    env: { ...process.env, PENNY_ZOOM: "1", PENNY_E2E_CHANNEL: "chromium" },
    shell: process.platform === "win32",
  },
);
process.exit(result.status ?? 1);
