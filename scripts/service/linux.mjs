import fs from "node:fs";
import { systemBin } from "../lib/system-bin.mjs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PORT, REPO_ROOT, renderTemplate } from "./paths.mjs";
import { addManagedBlock, removeManagedBlock } from "./hosts.mjs";
import { rotateLogs } from "./logs.mjs";

const UNIT_NAME = "penny.service";
const UNIT_DIR = path.join(
  process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config"),
  "systemd",
  "user",
);
const UNIT_PATH = path.join(UNIT_DIR, UNIT_NAME);
const LOG_DIR = path.join(
  process.env.XDG_STATE_HOME ?? path.join(os.homedir(), ".local", "state"),
  "penny",
  "log",
);

function whichNode() {
  const r = spawnSync(systemBin("which"), ["node"], { encoding: "utf-8" });
  if (r.status !== 0) throw new Error("Cannot find `node` on PATH.");
  return r.stdout.trim();
}

function ensureLogDir() {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  try {
    fs.chmodSync(LOG_DIR, 0o700);
  } catch {
    // best-effort
  }
}

// A user service needs lingering to keep running after logout, and after a reboot at boot time.
function enableLinger() {
  const r = spawnSync(systemBin("loginctl"), ["enable-linger"], { stdio: "ignore" });
  if (r.status !== 0) {
    console.warn(
      "Could not enable lingering. Run `loginctl enable-linger $USER` to keep Penny running after logout.",
    );
  }
}

function writeUnit() {
  const nodePath = whichNode();
  const pathEnv = `${path.dirname(nodePath)}:/usr/local/bin:/usr/bin:/bin`;
  const content = renderTemplate("penny.service", {
    nodePath,
    repoRoot: REPO_ROOT,
    port: PORT,
    pathEnv,
    logDir: LOG_DIR,
  });
  fs.mkdirSync(UNIT_DIR, { recursive: true });
  fs.writeFileSync(UNIT_PATH, content, { mode: 0o644 });
}

function systemctl(args, opts = {}) {
  return spawnSync(systemBin("systemctl"), ["--user", ...args], {
    encoding: "utf-8",
    stdio: opts.stdio ?? "inherit",
  });
}

function checkPortBinding() {
  const r = spawnSync(systemBin("ss"), ["-Hltn", `sport = :${PORT}`], { encoding: "utf-8" });
  if (r.status !== 0) {
    return { listening: false };
  }
  const lines = r.stdout.split("\n").filter(Boolean);
  const onLoopback = lines.some(
    (l) => l.includes(`127.0.0.1:${PORT}`) || l.includes(`[::1]:${PORT}`),
  );
  const onWildcard = lines.some((l) => l.includes(`0.0.0.0:${PORT}`) || l.includes(`*:${PORT}`));
  return { listening: lines.length > 0, onLoopback, onWildcard };
}

function ensureSystemdAvailable() {
  const r = spawnSync(systemBin("systemctl"), ["--user", "is-system-running"], {
    encoding: "utf-8",
  });
  if (r.error || (r.status !== 0 && !r.stdout)) {
    throw new Error(
      "systemd user instance not available. " +
        "On WSL/some minimal distros, enable lingering: `loginctl enable-linger $USER`. " +
        "Or run the server manually with `npm run start`.",
    );
  }
}

function preflight() {
  if (!fs.existsSync(path.join(REPO_ROOT, ".next"))) {
    console.warn("WARNING: .next/ not found. Run `npm run build` before installing the service.");
  }
}

export async function run(cmd, { friendlyUrl }) {
  switch (cmd) {
    case "install": {
      preflight();
      ensureSystemdAvailable();
      ensureLogDir();
      rotateLogs(LOG_DIR);
      writeUnit();
      systemctl(["daemon-reload"]);
      enableLinger();
      systemctl(["enable", UNIT_NAME]);
      // restart also starts the service, and replaces a running unit after an update.
      systemctl(["restart", UNIT_NAME]);
      try {
        addManagedBlock();
      } catch (err) {
        console.error(`Hosts file edit failed: ${err.message}`);
        console.error("Service is still installed. You can fix hosts later.");
      }
      setTimeout(() => {
        const state = checkPortBinding();
        if (state.onWildcard) {
          console.error(
            `DANGER: server is bound to wildcard address on :${PORT}. ` +
              `Stop the service immediately with: npm run service:stop`,
          );
          process.exit(1);
        }
        console.log(`Penny is running. Open ${friendlyUrl}.`);
      }, 1500);
      return;
    }
    case "uninstall": {
      systemctl(["disable", "--now", UNIT_NAME]);
      if (fs.existsSync(UNIT_PATH)) fs.unlinkSync(UNIT_PATH);
      systemctl(["daemon-reload"]);
      try {
        removeManagedBlock();
      } catch (err) {
        console.error(`Hosts file cleanup failed: ${err.message}`);
      }
      console.log("Penny service removed. The repo and data/ directory are untouched.");
      return;
    }
    case "start": {
      systemctl(["start", UNIT_NAME]);
      return;
    }
    case "stop": {
      systemctl(["stop", UNIT_NAME]);
      return;
    }
    case "status": {
      systemctl(["status", UNIT_NAME, "--no-pager"]);
      const port = checkPortBinding();
      console.log(
        `\nPort ${PORT}: ${
          port.onLoopback ? "127.0.0.1 (ok)" : port.onWildcard ? "WILDCARD (NOT OK)" : "not bound"
        }`,
      );
      return;
    }
    case "logs": {
      // The unit appends to files, not the journal, so tail the files the unit writes.
      ensureLogDir();
      const outLog = path.join(LOG_DIR, "out.log");
      const errLog = path.join(LOG_DIR, "err.log");
      console.log(`tail -f ${errLog} ${outLog}`);
      spawnSync(systemBin("tail"), ["-f", errLog, outLog], { stdio: "inherit" });
      return;
    }
    case "open": {
      spawnSync(systemBin("xdg-open"), [friendlyUrl], { stdio: "inherit" });
      return;
    }
  }
}
