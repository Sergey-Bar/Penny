import { describe, expect, it } from "vitest";
import fs from "node:fs";

const read = (file: string) => fs.readFileSync(file, "utf8");

describe("Linux service install", () => {
  it("lets an always-on user service restart and survive logout", () => {
    const script = read("scripts/service/linux.mjs");
    // enable alone does not replace a running unit after an update or rebuild.
    expect(script).toContain('systemctl(["restart", UNIT_NAME])');
    expect(script).toContain('spawnSync(systemBin("loginctl"), ["enable-linger"]');
    expect(script).toContain("enableLinger()");
  });

  it("tails the files the unit writes instead of an empty journal", () => {
    const script = read("scripts/service/linux.mjs");
    const logs = script.slice(script.indexOf('case "logs"'));
    expect(logs).toContain('path.join(LOG_DIR, "out.log")');
    expect(logs).toContain('path.join(LOG_DIR, "err.log")');
    expect(logs).toContain('spawnSync(systemBin("tail"), ["-f", errLog, outLog]');
    expect(logs).not.toContain("journalctl");
  });

  it("rotates logs on install and through the running server", () => {
    expect(read("scripts/service/linux.mjs")).toContain("rotateLogs(LOG_DIR)");
    expect(read("scripts/service/macos.mjs")).toContain("rotateLogs(LOG_DIR)");
    expect(read("scripts/serve.mjs")).toContain("rotateLogs(logDir)");
  });
});

describe("systemd unit permissions and log directory", () => {
  it("allows writes to the default encrypted-backup folder", () => {
    const unit = read("scripts/service/templates/penny.service");
    expect(unit).toContain('ReadWritePaths="-%h/Documents/Penny backups"');
  });

  it("passes the log folder to the server for rotation", () => {
    expect(read("scripts/service/templates/penny.service")).toContain(
      'Environment="PENNY_LOG_DIR={{logDir}}"',
    );
    expect(read("scripts/service/templates/com.penny.app.plist")).toContain(
      "<key>PENNY_LOG_DIR</key>",
    );
  });
});
