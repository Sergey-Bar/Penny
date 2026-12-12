#!/usr/bin/env node
/** Run the 3-browser release matrix or the 3-browser a11y matrix. */
import { spawnSync } from "node:child_process";

const a11y = process.argv.includes("--a11y");
const projects = a11y
  ? ["a11y-webkit", "a11y-firefox"]
  : ["desktop-webkit", "iphone-webkit", "desktop-firefox"];
const result = spawnSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["playwright", "test", ...projects.flatMap((project) => ["--project", project])],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PENNY_E2E_CHANNEL: "chromium",
      PENNY_BROWSER_MATRIX: a11y ? process.env.PENNY_BROWSER_MATRIX : "1",
      PENNY_A11Y_MATRIX: a11y ? "1" : process.env.PENNY_A11Y_MATRIX,
    },
    shell: process.platform === "win32",
  },
);
process.exit(result.status ?? 1);
