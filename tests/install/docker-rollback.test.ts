import { describe, expect, it } from "vitest";
import fs from "node:fs";

const read = (file: string) => fs.readFileSync(file, "utf8");

describe("Docker update rollback restores the pre-update database", () => {
  it("bash: restores /data/backups before starting the previous image", () => {
    const script = read("scripts/docker/update.sh");
    const restore = script.indexOf("restore_latest_backup()");
    const call = script.indexOf("restore_latest_backup ||");
    const previousStart = script.indexOf("docker compose up -d --no-build");
    expect(restore).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(restore);
    expect(previousStart).toBeGreaterThan(call);
    expect(script.slice(restore, call)).toMatch(/\/data\/backups/);
    expect(script.slice(restore, call)).toMatch(/penny\.db/);
  });

  it("PowerShell: restores /data/backups before starting the previous image", () => {
    const script = read("scripts/docker/update.ps1");
    const restore = script.indexOf("function Restore-LatestBackup");
    const call = script.indexOf("-not (Restore-LatestBackup)");
    const previousStart = script.indexOf("docker compose up -d --no-build");
    expect(restore).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(restore);
    expect(previousStart).toBeGreaterThan(call);
    expect(script.slice(restore, call)).toMatch(/\/data\/backups/);
    expect(script.slice(restore, call)).toMatch(/penny\.db/);
  });
});
