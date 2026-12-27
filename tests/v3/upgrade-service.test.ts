import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startUpgradeService, type UpgradeService } from "../../packages/db/src";
import { UpgradeRunner } from "../../tools/legacy-sqlite-import/runner";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";
import { writeSqliteFixture } from "./fixture";

describe("upgrade service", () => {
  let postgres: TestPostgres;
  let dbName = "";
  let runner: UpgradeRunner;
  let service: UpgradeService;
  let temp = "";
  const token = "test-token-0123456789abcdef0123456789abcdef";
  let cookie = "";

  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_upgrade_${Date.now()}`;
    const targetUrl = await createDatabase(postgres.adminUrl, dbName);
    temp = fs.mkdtempSync(path.join(os.tmpdir(), "penny-upgrade-"));
    const sourcePath = path.join(temp, "penny.db");
    writeSqliteFixture(sourcePath);
    runner = new UpgradeRunner({
      sourcePath,
      targetUrl,
      backupDir: path.join(temp, "backups"),
      stateDir: path.join(temp, "state"),
      mode: "dry-run",
    });
    service = await startUpgradeService({ runner, token, port: 0 });
  });

  afterAll(async () => {
    await service?.close();
    await runner?.close();
    if (dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    if (temp) fs.rmSync(temp, { recursive: true, force: true });
  });

  it("requires the one-time token and serves the accessible page", async () => {
    const denied = await fetch(service.url);
    expect(denied.status).toBe(401);

    const exchange = await fetch(`${service.url}?token=${token}`, { redirect: "manual" });
    expect(exchange.status).toBe(302);
    cookie = (exchange.headers.get("set-cookie") ?? "").split(";")[0];
    expect(cookie).toContain("penny_upgrade=");

    const page = await fetch(service.url, { headers: { cookie } });
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('role="progressbar"');
    expect(html).toContain("prefers-reduced-motion");
    expect(html).toContain("No household values");
  });

  it("runs to a verified completion and rolls back", async () => {
    const health = await fetch(`${service.url}health`);
    expect(await health.json()).toMatchObject({ ok: true, status: "idle" });

    const missingHeader = await fetch(`${service.url}upgrade/start`, {
      method: "POST",
      headers: { cookie },
    });
    expect(missingHeader.status).toBe(400);

    const started = await fetch(`${service.url}upgrade/start`, {
      method: "POST",
      headers: { cookie, "x-penny-upgrade": "1" },
    });
    expect(started.status).toBe(202);
    const state = await started.json();
    expect(state.phase).toBe("done");
    expect(state.status).toBe("completed");
    expect(state.progress.rowsTotal).toBeGreaterThan(0);
    expect(state.backup.path).toMatch(/backups/);

    const rolled = await fetch(`${service.url}upgrade/rollback`, {
      method: "POST",
      headers: { cookie, "x-penny-upgrade": "1" },
    });
    expect(rolled.status).toBe(202);
    expect(await rolled.json()).toMatchObject({ phase: "rolled_back", status: "rolled_back" });
  });
});
