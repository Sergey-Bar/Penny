import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  createAccount,
  createManualTransaction,
  createPgClient,
  enableAppRole,
  ensureWorkspace,
  exportWorkspaceData,
  getBaseCurrency,
  getWealthSummary,
  listAccounts,
  listCategories,
  listPushSubscriptions,
  listTransactions,
  listWorkspaceDevices,
  pairWorkspaceDevice,
  previewWorkspaceWipe,
  runPostgresMigrations,
  savePushSubscription,
  deletePushSubscription,
  type SqlClient,
} from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

// The desktop app connects as the cluster's superuser, which RLS ignores. enableAppRole switches
// the app to penny_app; these are the flows the app runs, checked under that role.
describe("the app under the limited penny_app role", () => {
  let postgres: TestPostgres;
  let dbName = "";
  let ownerUrl = "";
  let owner: SqlClient;
  let app: SqlClient;
  let a = "";
  let b = "";

  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_app_role_${Date.now()}`;
    ownerUrl = await createDatabase(postgres.adminUrl, dbName);
    owner = createPgClient({ connectionString: ownerUrl, max: 2 });
    await runPostgresMigrations(owner);
    a = (await ensureWorkspace(owner, { name: "A", slug: "a" })).workspaceId;
    b = (await ensureWorkspace(owner, { name: "B", slug: "b" })).workspaceId;
    const appUrl = await enableAppRole(owner, ownerUrl);
    expect(appUrl).toMatch(/^postgres(ql)?:\/\/penny_app:/);
    app = createPgClient({ connectionString: appUrl ?? "", max: 2 });
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await owner?.close();
    if (dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
  });

  it("is not a superuser and cannot bypass RLS", async () => {
    const role = await app.get<{ rolsuper: boolean; rolbypassrls: boolean }>(
      "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user",
    );
    expect(role).toEqual({ rolsuper: false, rolbypassrls: false });
  });

  it("runs the money flows and sees only its own workspace", async () => {
    const [category] = await listCategories(app, a);
    const account = await createAccount(app, a, { label: "Cash", kind: "bank", currency: "ILS" });
    await createManualTransaction(app, a, {
      accountNumber: account.number,
      date: "2026-02-02",
      description: "Groceries",
      amount: "10.00",
      kind: "expense",
      categoryId: Number(category.id),
    });
    expect((await listTransactions(app, a)).total).toBe(1);
    expect((await listTransactions(app, b)).total).toBe(0);
    expect(await listAccounts(app, b)).toHaveLength(0);
    expect((await getWealthSummary(app, a)).accounts).toBeDefined();
    expect(await getBaseCurrency(app)).toBe("ILS");
    expect((await exportWorkspaceData(app, a)).format).toBe("penny-workspace-v3");
    expect((await previewWorkspaceWipe(app, a)).totalRows).toBeGreaterThan(0);
  });

  it("saves push subscriptions and pairs devices under the workspace", async () => {
    const sub = { endpoint: "https://push.example/1", p256dh: "k", auth: "s" };
    expect(await savePushSubscription(app, a, sub)).toBe(true);
    expect(await listPushSubscriptions(app, a)).toHaveLength(1);
    expect(await listPushSubscriptions(app, b)).toHaveLength(0);
    await deletePushSubscription(app, a, sub.endpoint);
    expect(await listPushSubscriptions(app, a)).toHaveLength(0);

    const paired = await pairWorkspaceDevice(app, a, { name: "Phone", platform: "android" });
    expect(paired).toBeTruthy();
    expect(await listWorkspaceDevices(app, a)).toHaveLength(1);
    expect(await listWorkspaceDevices(app, b)).toHaveLength(0);
  });

  it("gets a fresh password on every start, so an old one stops working", async () => {
    const first = new URL((await enableAppRole(owner, ownerUrl)) ?? "");
    const second = await enableAppRole(owner, ownerUrl);
    const stale = new pg.Client({ connectionString: first.toString() });
    await expect(stale.connect()).rejects.toThrow(/password authentication failed/);
    const fresh = new pg.Client({ connectionString: second ?? "" });
    await fresh.connect();
    await fresh.end();
  });

  it("does nothing for a connection that is already a limited role", async () => {
    const limited = createPgClient({
      connectionString: (await enableAppRole(owner, ownerUrl)) ?? "",
      max: 1,
    });
    try {
      expect(await enableAppRole(limited, "postgres://ignored@localhost/x")).toBeNull();
    } finally {
      await limited.close();
    }
  });
});
