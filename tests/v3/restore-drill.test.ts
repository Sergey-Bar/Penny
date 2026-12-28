import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapAppRole,
  createPgClient,
  runPostgresMigrations,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { verifyAll } from "../../tools/legacy-sqlite-import/verify";
import { createDatabase, dockerExec, startDockerPostgres, type TestPostgres } from "./pg-container";
import { openSqliteFixture } from "./fixture";

/**
 * v3 restore drill: ETL a SQLite fixture into a fresh database, take a real pg_dump, restore it into
 * another fresh database, and verify counts, checksums and RLS. PITR is not claimed: continuous WAL
 * archiving belongs to the operator and is documented as such.
 */
describe("v3 pg_dump/pg_restore drill", () => {
  let postgres: TestPostgres;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-restore-"));

  beforeAll(async () => {
    postgres = await startDockerPostgres();
  });

  afterAll(async () => {
    await postgres?.stop();
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  });

  it("restores a dump into a fresh database with counts, checksums and RLS intact", async () => {
    const started = Date.now();
    const sourceName = `penny_v3_dump_source_${Date.now()}`;
    const restoredName = `penny_v3_dump_restored_${Date.now()}`;
    const sourceUrl = await createDatabase(postgres.adminUrl, sourceName);
    const source: SqlClient = createPgClient({ connectionString: sourceUrl, max: 4 });
    const sqlite = openSqliteFixture(path.join(work, "fixture.db"), { transactions: 1000 });
    const dump = "/tmp/penny-v3.dump";
    let restored: SqlClient | null = null;
    try {
      await runPostgresMigrations(source);
      await etlAll(source, sqlite, { source: "sqlite:restore-drill" });

      dockerExec(postgres.container!, [
        "pg_dump",
        "-U",
        "postgres",
        "-d",
        sourceName,
        "-Fc",
        "-f",
        dump,
      ]);
      const restoredUrl = await createDatabase(postgres.adminUrl, restoredName);
      dockerExec(postgres.container!, ["pg_restore", "-U", "postgres", "-d", restoredName, dump]);
      restored = createPgClient({ connectionString: restoredUrl, max: 4 });

      const verification = await verifyAll(restored, sqlite);
      expect(verification.mismatches).toEqual([]);
      expect(verification.ok).toBe(true);
      const transactions = verification.counts.find((entry) => entry.table === "transactions");
      expect(transactions).toMatchObject({ sqlite: 1000, postgres: 1000, equal: true });

      const policies = await restored.get<{ n: string }>(
        "SELECT count(*)::text AS n FROM pg_policies WHERE schemaname = 'public'",
      );
      expect(Number(policies?.n)).toBeGreaterThanOrEqual(102);
      const pushRls = await restored.get<{ enabled: boolean; forced: boolean }>(
        `SELECT relrowsecurity AS enabled, relforcerowsecurity AS forced
             FROM pg_class WHERE relname = 'push_subscriptions'`,
      );
      expect(pushRls).toEqual({ enabled: true, forced: true });

      await bootstrapAppRole(restored);
      const visible = await restored.transaction(async (tx) => {
        await tx.query("SET LOCAL ROLE penny_app");
        await tx.query("SELECT set_config('app.current_workspace', '1', true)");
        return tx.get<{ n: string }>("SELECT count(*)::text AS n FROM transactions");
      });
      expect(Number(visible?.n)).toBe(1000);

      const report = {
        ok: true,
        transactions: 1000,
        policies: Number(policies?.n),
        durationMs: Date.now() - started,
        source: "pg_dump -Fc",
        restored: "pg_restore",
        pitr: "operator-owned WAL archiving, not claimed by this drill",
      };
      fs.mkdirSync(path.join(process.cwd(), "qa", "reports"), { recursive: true });
      fs.writeFileSync(
        path.join(process.cwd(), "qa", "reports", "v3-restore-drill.json"),
        `${JSON.stringify(report, null, 2)}\n`,
      );
      console.log(JSON.stringify(report));
    } finally {
      sqlite.close();
      await source.close();
      await restored?.close();
      dockerExec(postgres.container!, ["rm", "-f", dump]);
    }
  }, 300_000);
});
