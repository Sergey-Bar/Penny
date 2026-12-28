import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  appliedMigrations,
  authorizeDevice,
  bootstrapAppRole,
  checkPostgresMigrations,
  createDeviceSession,
  createAccount,
  createAsset,
  createBudget,
  createGoal,
  createManualTransaction,
  createPgClient,
  decideSyncConflict,
  ensureWorkspace,
  getHouseholdSummary,
  getObligationsSummary,
  getPipSummary,
  getPlanSummary,
  listAccounts,
  getTodaySummary,
  getWealthSummary,
  listCategories,
  listPushSubscriptions,
  listTransactions,
  revokeDeviceToken,
  savePushSubscription,
  MAX_PUSH_SUBSCRIPTIONS,
  runPostgresMigrations,
  setTransactionCategory,
  setTransactionExcluded,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll, targetTables, startMigrationRun } from "../../tools/legacy-sqlite-import/etl";
import { verifyAll } from "../../tools/legacy-sqlite-import/verify";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";
import { buildSqliteFixture } from "./fixture";

describe("Penny v3 PostgreSQL schema and ETL", () => {
  let postgres: TestPostgres;
  let schemaDb = "";
  let etlDb = "";
  let resumeDb = "";
  let client: SqlClient;
  let etlClient: SqlClient;
  let resumeClient: SqlClient;
  const versionClients: { db: string; client: SqlClient }[] = [];

  beforeAll(async () => {
    postgres = await startTestPostgres();
    schemaDb = `penny_v3_schema_${Date.now()}`;
    const schemaUrl = await createDatabase(postgres.adminUrl, schemaDb);
    client = createPgClient({ connectionString: schemaUrl, max: 4 });
    await runPostgresMigrations(client);
  });

  afterAll(async () => {
    await client?.close();
    await etlClient?.close();
    await resumeClient?.close();
    for (const entry of versionClients) {
      await entry.client.close();
      await dropDatabase(postgres.adminUrl, entry.db);
    }
    if (etlDb) await dropDatabase(postgres.adminUrl, etlDb);
    if (resumeDb) await dropDatabase(postgres.adminUrl, resumeDb);
    if (schemaDb) await dropDatabase(postgres.adminUrl, schemaDb);
    await postgres?.stop();
  });

  it("applies every migration once and records it", async () => {
    const status = await checkPostgresMigrations(client);
    expect(status).toEqual({ ok: true, pending: [], changed: [], unknown: [] });
    const applied = await appliedMigrations(client);
    expect(applied.map((migration) => migration.name)).toEqual([
      "0001_baseline.sql",
      "0002_views.sql",
      "0003_rls.sql",
      "0004_triggers.sql",
      "0005_etl.sql",
      "0006_sync.sql",
      "0007_sync_versions.sql",
      "0008_timestamp_bigint.sql",
      "0009_push_subscriptions.sql",
      "0010_push_subscription_scope.sql",
      "0011_sync_conflict_op.sql",
      "0012_child_table_rls.sql",
      "0013_idempotency_v3.sql",
      "0014_outbox_events.sql",
      "0015_audit_actor.sql",
      "0016_device_auth.sql",
      "0017_rate_limits.sql",
      "0018_ops_state.sql",
      "0019_entity_versions.sql",
      "0020_keyset_indexes.sql",
      "0021_export_jobs.sql",
      "0022_companion_auth.sql",
      "0023_pip_locales.sql",
      "0024_rules_v2.sql",
      "0025_card_cycles.sql",
      "0026_sms_proposals.sql",
      "0027_transfer_destinations.sql",
      "0028_api_tokens.sql",
      "0029_webhooks.sql",
      "0030_watch_only_wallets.sql",
      "0031_transactions_external_flow.sql",
      "0032_integration_registry.sql",
      "0033_household_fact_graph.sql",
      "0034_entitlements.sql",
      "0035_recommendations.sql",
      "0036_insurance_terms_claims.sql",
      "0037_pension_fund_snapshots.sql",
      "0038_sync_conflicts_review.sql",
      "0039_pension_sync_last_error.sql",
      "0040_plan_goal_details.sql",
      "0041_provider_health_error_code.sql",
      "0042_api_tokens_rls.sql",
      "0043_sms_proposals_rls.sql",
      "0044_more_rls.sql",
      "0045_workspace_files.sql",
      "0046_jobs_and_external_flow.sql",
    ]);

    const second = await runPostgresMigrations(client);
    expect(second.applied).toEqual([]);
    expect(second.skipped).toHaveLength(46);
  });

  it("creates the frozen surface plus v3 bookkeeping", async () => {
    const tables = await client.get<{ n: string }>(
      `SELECT count(*)::text AS n FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    expect(Number(tables?.n)).toBe(162);
    const views = await client.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM information_schema.views WHERE table_schema = 'public'",
    );
    expect(Number(views?.n)).toBe(4);
    const triggers = await client.get<{ n: string }>(
      `SELECT count(*)::text AS n FROM information_schema.triggers WHERE trigger_schema = 'public'`,
    );
    expect(Number(triggers?.n)).toBe(11);
    const policies = await client.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM pg_policies WHERE schemaname = 'public'",
    );
    expect(Number(policies?.n)).toBe(139);
  });

  it("uses numeric money, boolean flags, a generated personal amount and deferrable FKs", async () => {
    const money = await client.get<{
      data_type: string;
      numeric_precision: number;
      numeric_scale: number;
    }>(
      `SELECT data_type, numeric_precision, numeric_scale FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'charged_amount'`,
    );
    expect(money).toMatchObject({ data_type: "numeric", numeric_precision: 18, numeric_scale: 2 });

    const flag = await client.get<{ data_type: string }>(
      `SELECT data_type FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'is_excluded'`,
    );
    expect(flag?.data_type).toBe("boolean");

    const generated = await client.get<{ data_type: string; is_generated: string }>(
      `SELECT data_type, is_generated FROM information_schema.columns
        WHERE table_name = 'transactions' AND column_name = 'personal_amount'`,
    );
    expect(generated).toMatchObject({ data_type: "numeric", is_generated: "ALWAYS" });

    const fk = await client.get<{ condeferrable: boolean }>(
      `SELECT condeferrable FROM pg_constraint WHERE conname = 'fk_transactions_1'`,
    );
    expect(fk?.condeferrable).toBe(true);
  });

  it("isolates rows by workspace with RLS for the application role", async () => {
    await bootstrapAppRole(client);
    await client.query(
      "INSERT INTO workspaces (id, name, slug) VALUES (1, 'A', 'a'), (2, 'B', 'b')",
    );
    await client.query(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
       VALUES (1, 'bank-a', 'bank', '111', 'A account', 'ILS'),
              (2, 'bank-b', 'bank', '222', 'B account', 'ILS')`,
    );

    const visible = await client.transaction(async (tx) => {
      await tx.query("SET LOCAL ROLE penny_app");
      await tx.query("SELECT set_config('app.current_workspace', '1', true)");
      return tx.all<{ workspace_id: string }>(
        "SELECT workspace_id FROM accounts ORDER BY workspace_id",
      );
    });
    expect(visible).toEqual([{ workspace_id: "1" }]);

    await expect(
      client.transaction(async (tx) => {
        await tx.query("SET LOCAL ROLE penny_app");
        await tx.query("SELECT set_config('app.current_workspace', '1', true)");
        await tx.query(
          `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
           VALUES (2, 'bank-c', 'bank', '333', 'Leak', 'ILS')`,
        );
      }),
    ).rejects.toThrow(/row-level security/i);
  });

  it("forces RLS on every table that carries a workspace_id", async () => {
    const missing = await client.all<{ table: string }>(
      `SELECT c.relname AS table
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN information_schema.columns col
           ON col.table_schema = n.nspname AND col.table_name = c.relname
        WHERE n.nspname = 'public' AND c.relkind = 'r'
          AND col.column_name = 'workspace_id'
          AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)
        ORDER BY c.relname`,
    );
    // The token lookup is the reviewed exception: it is read before a workspace context exists and
    // stores only a token hash, ids, scopes and times, never household values. It stays listed
    // explicitly so a new unprotected table cannot appear silently.
    expect(missing.map((row) => row.table)).toEqual([
      "device_access_lookup",
      "device_pairing_lookup",
      "device_refresh_lookup",
      "device_token_lookup",
    ]);
  });

  it("scopes push subscriptions to a workspace and caps the fan-out", async () => {
    await client.query(
      "INSERT INTO workspaces (id, name, slug) VALUES (3, 'C', 'c'), (4, 'D', 'd')",
    );
    const shared = "https://fcm.googleapis.com/fcm/send/shared";
    expect(
      await savePushSubscription(client, "3", { endpoint: shared, p256dh: "p3", auth: "a3" }),
    ).toBe(true);
    // The same browser endpoint may be registered by a second workspace, but it must not move
    // or rewrite the first workspace's row.
    expect(
      await savePushSubscription(client, "4", { endpoint: shared, p256dh: "p4", auth: "a4" }),
    ).toBe(true);
    const first = await listPushSubscriptions(client, "3");
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ endpoint: shared, p256dh: "p3", auth: "a3" });
    const second = await listPushSubscriptions(client, "4");
    expect(second).toHaveLength(1);
    expect(second[0]).toMatchObject({ endpoint: shared, p256dh: "p4", auth: "a4" });

    const visible = await client.transaction(async (tx) => {
      await tx.query("SET LOCAL ROLE penny_app");
      await tx.query("SELECT set_config('app.current_workspace', '3', true)");
      return tx.all<{ workspace_id: string }>("SELECT workspace_id FROM push_subscriptions");
    });
    expect(visible).toEqual([{ workspace_id: "3" }]);
    await expect(
      client.transaction(async (tx) => {
        await tx.query("SET LOCAL ROLE penny_app");
        await tx.query("SELECT set_config('app.current_workspace', '3', true)");
        await tx.query(
          `INSERT INTO push_subscriptions (workspace_id, endpoint, p256dh, auth)
           VALUES (4, 'https://fcm.googleapis.com/fcm/send/leak', 'p', 'a')`,
        );
      }),
    ).rejects.toThrow(/row-level security/i);

    for (let index = 1; index < MAX_PUSH_SUBSCRIPTIONS; index += 1) {
      await expect(
        savePushSubscription(client, "3", {
          endpoint: `https://fcm.googleapis.com/fcm/send/cap-${index}`,
          p256dh: "p",
          auth: "a",
        }),
      ).resolves.toBe(true);
    }
    expect(
      await savePushSubscription(client, "3", {
        endpoint: "https://fcm.googleapis.com/fcm/send/over-cap",
        p256dh: "p",
        auth: "a",
      }),
    ).toBe(false);
    // Refreshing an existing endpoint still works at the cap.
    await expect(
      savePushSubscription(client, "3", { endpoint: shared, p256dh: "p3-new", auth: "a3-new" }),
    ).resolves.toBe(true);
    expect((await listPushSubscriptions(client, "3")).length).toBe(MAX_PUSH_SUBSCRIPTIONS);
  });

  it("creates, authorizes and revokes a scoped device token", async () => {
    const deviceId = crypto.randomUUID();
    const session = await client.transaction(async (tx) => {
      await tx.query("SELECT set_config('app.current_workspace', '1', true)");
      return createDeviceSession(tx, {
        workspaceId: 1,
        deviceId,
        name: "Test phone",
        platform: "ios",
        publicKey: Buffer.from("test-public-key"),
        keyId: "key-1",
        scopes: ["sync:read", "sync:write"],
      });
    });

    await expect(authorizeDevice(client, session.token)).resolves.toMatchObject({
      workspaceId: "1",
      deviceId,
      scopes: ["sync:read", "sync:write"],
    });
    await expect(authorizeDevice(client, "pnd_not-a-token")).resolves.toBeNull();

    await expect(revokeDeviceToken(client, session.token)).resolves.toBe(true);
    await expect(authorizeDevice(client, session.token)).resolves.toBeNull();

    expect(
      decideSyncConflict({ entityType: "transactions", baseVersion: 1, serverVersion: 2 }),
    ).toBe("review");
    expect(
      decideSyncConflict({ entityType: "workspace_theme", baseVersion: 1, serverVersion: 2 }),
    ).toBe("apply");
  });

  it("copies a SQLite fixture, rounds money once and verifies counts and checksums", async () => {
    etlDb = `penny_v3_etl_${Date.now()}`;
    const etlUrl = await createDatabase(postgres.adminUrl, etlDb);
    etlClient = createPgClient({ connectionString: etlUrl, max: 4 });
    await runPostgresMigrations(etlClient);

    const sqlite = buildSqliteFixture();
    try {
      const report = await etlAll(etlClient, sqlite, { source: "sqlite:fixture" });
      const transactions = report.tables.find((table) => table.table === "transactions");
      expect(transactions?.inserted).toBe(1);
      expect(report.missingSourceTables).not.toContain("transactions");

      const money = await etlClient.get<{ charged_amount: string }>(
        "SELECT charged_amount::text FROM transactions WHERE id = 1",
      );
      expect(money?.charged_amount).toBe("-12.35");

      const flags = await etlClient.get<{ is_excluded: boolean; needs_review: boolean }>(
        "SELECT is_excluded, needs_review FROM transactions WHERE id = 1",
      );
      expect(flags).toEqual({ is_excluded: false, needs_review: false });

      const reasons = await etlClient.get<{ reasons: unknown }>(
        "SELECT category_reasons_json AS reasons FROM transactions WHERE id = 1",
      );
      expect(reasons?.reasons).toEqual({ why: "weekly shop" });

      const verification = await verifyAll(etlClient, sqlite);
      expect(verification.mismatches).toEqual([]);
      expect(verification.ok).toBe(true);

      const second = await etlAll(etlClient, sqlite, { source: "sqlite:fixture" });
      const secondTransactions = second.tables.find((table) => table.table === "transactions");
      expect(secondTransactions?.inserted).toBe(0);

      const next = await etlClient.get<{ n: string }>(
        "SELECT nextval(pg_get_serial_sequence('transactions', 'id'))::text AS n",
      );
      expect(Number(next?.n)).toBe(2);
    } finally {
      sqlite.close();
    }
  });

  it.each([
    { label: "v2.0", through: 127 },
    { label: "v2.1", through: 132 },
  ])("copies a $label SQLite fixture and verifies it", async ({ through }) => {
    const dbName = `penny_v3_${through}_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    const legacy = createPgClient({ connectionString: url, max: 4 });
    versionClients.push({ db: dbName, client: legacy });
    await runPostgresMigrations(legacy);

    const sqlite = buildSqliteFixture({ throughMigration: through, transactions: 3 });
    try {
      const report = await etlAll(legacy, sqlite, { source: `sqlite:fixture-${through}` });
      const transactions = report.tables.find((table) => table.table === "transactions");
      expect(transactions?.sourceRows).toBe(3);
      expect(transactions?.inserted).toBe(3);
      const verification = await verifyAll(legacy, sqlite);
      expect(verification.mismatches).toEqual([]);
      expect(verification.ok).toBe(true);
    } finally {
      sqlite.close();
    }
  });

  it("reads and writes the core v3 repositories on Postgres", async () => {
    const boot = await ensureWorkspace(etlClient, {
      name: "Fresh install",
      slug: `fresh-${Date.now()}`,
      profileName: "Owner",
    });
    expect(boot.workspaceId).toBeTruthy();
    expect(boot.profileId).toBeTruthy();
    expect(boot.categoriesCreated).toBeGreaterThan(0);
    expect((await listCategories(etlClient, boot.workspaceId)).length).toBe(boot.categoriesCreated);

    const summary = await getTodaySummary(etlClient, "1", {
      from: "2026-01-01",
      to: "2026-01-31",
    });
    expect(summary.accounts).toHaveLength(1);
    expect(summary.month.income).toBe("0.00");
    expect(summary.month.expense).toBe("12.35");
    expect(summary.month.net).toBe("-12.35");
    expect(summary.netWorth).toBe("12.35");

    const plan = await getPlanSummary(etlClient, "1", "2026-01");
    expect(plan).toMatchObject({ period: "2026-01", budgetsTotal: "0", lines: [] });
    const wealth = await getWealthSummary(etlClient, "1");
    expect(wealth).toMatchObject({
      accounts: "12.35",
      assets: "0.00",
      liabilities: "0.00",
      netWorth: "12.35",
      holdings: 0,
    });
    const obligations = await getObligationsSummary(etlClient, "1");
    expect(obligations).toMatchObject({
      lent: "0",
      borrowed: "0",
      insuranceCount: 0,
      commitmentsCount: 0,
    });
    const household = await getHouseholdSummary(etlClient, "1");
    expect(household.profiles).toHaveLength(1);
    expect(household.profiles[0]).toMatchObject({ name: "Owner" });
    const pip = await getPipSummary(etlClient, "1");
    expect(pip).toMatchObject({ threads: 0, lastThreadAt: null });

    const list = await listTransactions(etlClient, "1", { from: "2026-01-01", to: "2026-01-31" });
    expect(list.total).toBe(1);
    expect(list.transactions[0]).toMatchObject({
      description: "Supermarket",
      chargedAmount: "-12.35",
      categoryName: "Groceries",
      isExcluded: false,
    });

    expect(await setTransactionCategory(etlClient, "1", 1, 2)).toBe(true);
    const updated = await etlClient.get<{ category_id: string; needs_review: boolean }>(
      "SELECT category_id::text AS category_id, needs_review FROM transactions WHERE id = 1",
    );
    expect(updated).toEqual({ category_id: "2", needs_review: false });

    expect(await setTransactionExcluded(etlClient, "1", 1, true)).toBe(true);
    const hidden = await listTransactions(etlClient, "1", { hidden: true });
    expect(hidden.total).toBe(1);

    const audit = await etlClient.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM audit_log WHERE entity_type = 'transactions'",
    );
    expect(Number(audit?.n)).toBe(2);

    const accounts = await listAccounts(etlClient, "1");
    expect(accounts).toHaveLength(1);
    const created = await createManualTransaction(etlClient, "1", {
      accountNumber: "123",
      date: "2026-02-01",
      description: "Manual entry",
      amount: "25.00",
      kind: "expense",
      categoryId: 1,
    });
    expect(created.id).toBeGreaterThan(0);
    const afterManual = await listTransactions(etlClient, "1", { search: "Manual entry" });
    expect(afterManual.total).toBe(1);
    expect(afterManual.transactions[0]).toMatchObject({
      chargedAmount: "-25.00",
      description: "Manual entry",
    });
    const auditAfter = await etlClient.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM audit_log WHERE entity_type = 'transactions'",
    );
    expect(Number(auditAfter?.n)).toBe(3);

    const cash = await createAccount(etlClient, "1", {
      label: "Cash",
      kind: "bank",
      currency: "ILS",
    });
    expect(cash).toMatchObject({ label: "Cash", kind: "bank", currency: "ILS" });
    await createManualTransaction(etlClient, "1", {
      accountNumber: cash.number,
      date: "2026-02-02",
      description: "Cash expense",
      amount: "10.00",
      kind: "expense",
      categoryId: 1,
    });
    expect(await listAccounts(etlClient, "1")).toHaveLength(2);
    const wealthAfter = await getWealthSummary(etlClient, "1");
    expect(wealthAfter.accounts).toBe("2.35");
    expect(wealthAfter.netWorth).toBe("2.35");

    const goal = await createGoal(etlClient, "1", {
      name: "Trip",
      targetAmount: "5000.00",
      targetDate: "2027-01-01",
    });
    expect(goal.id).toBeGreaterThan(0);
    const planAfter = await getPlanSummary(etlClient, "1", "2026-01");
    expect(planAfter.goals).toMatchObject({ count: 1, target: "5000.00", saved: "0.00" });

    const asset = await createAsset(etlClient, "1", { name: "Car", value: "90000.00" });
    expect(asset.id).toBeGreaterThan(0);
    const wealthWithAsset = await getWealthSummary(etlClient, "1");
    expect(wealthWithAsset.assets).toBe("90000.00");
    expect(wealthWithAsset.netWorth).toBe("90002.35");

    const budget = await createBudget(etlClient, "1", {
      categoryId: 1,
      monthlyAmount: "1200.00",
      period: "2026-01",
    });
    expect(budget.budgetId).toBeGreaterThan(0);
    const planWithBudget = await getPlanSummary(etlClient, "1", "2026-01");
    expect(planWithBudget.budgetsTotal).toBe("1200.00");
    expect(planWithBudget.lines).toHaveLength(1);
    expect(planWithBudget.lines[0]).toMatchObject({ categoryId: 1, amount: "1200.00" });
  });

  it("resumes a failed ETL from the last table checkpoint", async () => {
    resumeDb = `penny_v3_resume_${Date.now()}`;
    const resumeUrl = await createDatabase(postgres.adminUrl, resumeDb);
    resumeClient = createPgClient({ connectionString: resumeUrl, max: 4 });
    await runPostgresMigrations(resumeClient);

    const runId = await startMigrationRun(resumeClient, "sqlite:fixture", "postgres");
    const sqlite = buildSqliteFixture();
    let firstTable = "";
    try {
      await expect(
        etlAll(resumeClient, sqlite, {
          source: "sqlite:fixture",
          resumeRunId: runId,
          onTableDone: (result) => {
            if (result.inserted === 0) return;
            firstTable = result.table;
            throw new Error("simulated crash");
          },
        }),
      ).rejects.toThrow("simulated crash");

      const checkpoints = await resumeClient.all<{ table_name: string; rows_copied: string }>(
        "SELECT table_name, rows_copied::text AS rows_copied FROM migration_checkpoints WHERE run_id = $1",
        [runId],
      );
      expect(firstTable).not.toBe("");
      const failedTable = checkpoints.find((checkpoint) => checkpoint.table_name === firstTable);
      expect(failedTable).toBeDefined();
      expect(Number(failedTable?.rows_copied)).toBeGreaterThan(0);

      const resumed = await etlAll(resumeClient, sqlite, {
        source: "sqlite:fixture",
        resumeRunId: runId,
      });
      expect(resumed.runId).toBe(runId);
      const verification = await verifyAll(resumeClient, sqlite);
      expect(verification.mismatches).toEqual([]);
      expect(verification.ok).toBe(true);

      const run = await resumeClient.get<{ status: string }>(
        "SELECT status FROM migration_runs WHERE id = $1",
        [runId],
      );
      expect(run?.status).toBe("completed");
    } finally {
      sqlite.close();
    }
  });

  it("resumes after a crash at every table checkpoint", async () => {
    const sqlite = buildSqliteFixture({ transactions: 5 });
    const sourceTables = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all()
      .map((row) => (row as { name: string }).name)
      .filter((name) => {
        const count = sqlite.prepare(`SELECT count(*) AS n FROM "${name}"`).get() as { n: number };
        return count.n > 0;
      });
    const targetNames = new Set((await targetTables(client)).map((table) => table.name));
    const seeded = sourceTables.filter((name) => targetNames.has(name));
    expect(seeded.length).toBeGreaterThan(5);
    const templateName = `penny_v3_every_template_${Date.now()}`;
    const templateUrl = await createDatabase(postgres.adminUrl, templateName);
    const templateClient = createPgClient({ connectionString: templateUrl, max: 2 });
    await runPostgresMigrations(templateClient);
    await templateClient.close();
    try {
      for (const [index, table] of seeded.entries()) {
        const dbName = `penny_v3_every_${index}_${Date.now()}`;
        const url = await createDatabase(postgres.adminUrl, dbName, templateName);
        const every = createPgClient({ connectionString: url, max: 4 });
        try {
          const runId = await startMigrationRun(
            every,
            "sqlite:fixture-every-checkpoint",
            "postgres",
          );
          await expect(
            etlAll(every, sqlite, {
              source: "sqlite:fixture-every-checkpoint",
              resumeRunId: runId,
              onTableDone: (result) => {
                if (result.table === table) throw new Error(`simulated crash at ${table}`);
              },
            }),
          ).rejects.toThrow(`simulated crash at ${table}`);

          const checkpoints = await every.all<{ table_name: string; rows_copied: string }>(
            "SELECT table_name, rows_copied::text AS rows_copied FROM migration_checkpoints WHERE run_id = $1",
            [runId],
          );
          const checkpoint = checkpoints.find((entry) => entry.table_name === table);
          expect(checkpoint, table).toBeDefined();
          expect(Number(checkpoint?.rows_copied), table).toBeGreaterThan(0);

          const resumed = await etlAll(every, sqlite, {
            source: "sqlite:fixture-every-checkpoint",
            resumeRunId: runId,
          });
          expect(resumed.runId).toBe(runId);
          const verification = await verifyAll(every, sqlite);
          expect(verification.mismatches, table).toEqual([]);
          expect(verification.ok, table).toBe(true);
          const run = await every.get<{ status: string }>(
            "SELECT status FROM migration_runs WHERE id = $1",
            [runId],
          );
          expect(run?.status).toBe("completed");
        } finally {
          await every.close();
          await dropDatabase(postgres.adminUrl, dbName);
        }
      }
    } finally {
      sqlite.close();
      await dropDatabase(postgres.adminUrl, templateName);
    }
  }, 600_000);
});
