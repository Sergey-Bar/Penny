import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addWorkspaceMember,
  applySharedConfigImport,
  authenticatePlatformUser,
  createCategory,
  createPlatformUser,
  createRule,
  exportSharedConfig,
  parseSharedConfig,
  previewSharedConfigImport,
  sharedConfigChecksum,
  type SqlClient,
  type SharedConfigSnapshot,
} from "../../packages/db/src";
import { callRoute, readJson } from "./helpers/api";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

/** Builds a valid checksummed snapshot from a payload patch for validation tests. */
function sign(
  base: Pick<SharedConfigSnapshot, "categories" | "rules">,
  exportedAt = new Date().toISOString(),
): SharedConfigSnapshot {
  return {
    format: "penny-shared-config",
    version: 1,
    exportedAt,
    categories: base.categories,
    rules: base.rules,
    checksum: sharedConfigChecksum(base),
  };
}

describe("shared household config", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let adminToken: string;
  let editorToken: string;
  let viewerToken: string;
  let exported: SharedConfigSnapshot;

  const headers = (token: string, workspaceId = "1") => ({
    "content-type": "application/json",
    "x-workspace-id": workspaceId,
    cookie: `penny-user=${token}`,
  });

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_shared_config");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (2, 'Other', 'other')");

    const food = await createCategory(client, "1", {
      name: "Food",
      kind: "expense",
      color: "#A4C386",
      description: "Groceries and eating out",
    });
    const transport = await createCategory(client, "1", {
      name: "Transport",
      kind: "expense",
      color: "#65C1D1",
    });
    const fuel = await createCategory(client, "1", {
      name: "Fuel",
      kind: "expense",
      color: "#73C4A8",
      parentId: transport.id,
      description: "Gas stations",
    });
    await client.query(
      `INSERT INTO budgets (workspace_id, category_id, monthly_amount)
       VALUES (1, $1, 1500.50), (1, $2, 300)`,
      [food.id, fuel.id],
    );
    await createRule(client, "1", {
      field: "merchant",
      op: "contains",
      value: "Shufersal",
      categoryId: food.id,
    });
    await createRule(client, "1", {
      field: "account",
      op: "equals",
      value: "Visa 1234",
      categoryId: fuel.id,
    });

    await createPlatformUser(client, {
      name: "Owner",
      username: "owner",
      password: "a-long-owner-password",
      admin: true,
    });
    const editorId = await createPlatformUser(client, {
      name: "Editor",
      username: "editor",
      password: "a-long-editor-password",
    });
    const viewerId = await createPlatformUser(client, {
      name: "Viewer",
      username: "viewer",
      password: "a-long-viewer-password",
    });
    await addWorkspaceMember(client, editorId, 1, "editor");
    await addWorkspaceMember(client, viewerId, 1, "viewer");
    const login = async (username: string, password: string, ip: string) => {
      const result = await authenticatePlatformUser(client, {
        username,
        password,
        ip,
        meta: { userAgent: "test" },
      });
      if (!("token" in result)) throw new Error("login failed");
      return result.token;
    };
    adminToken = await login("owner", "a-long-owner-password", "10.0.5.1");
    editorToken = await login("editor", "a-long-editor-password", "10.0.5.2");
    viewerToken = await login("viewer", "a-long-viewer-password", "10.0.5.3");

    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;

    exported = await exportSharedConfig(client, "1");
  });

  afterAll(async () => {
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("exports categories with budgets and rules as a checksummed snapshot", () => {
    expect(exported.format).toBe("penny-shared-config");
    expect(exported.version).toBe(1);
    expect(exported.categories.map((category) => category.name).sort()).toEqual([
      "Food",
      "Fuel",
      "Transport",
    ]);
    const food = exported.categories.find((category) => category.name === "Food");
    expect(food).toMatchObject({
      parentName: null,
      kind: "expense",
      color: "#a4c386",
      description: "Groceries and eating out",
      monthlyBudget: 1500.5,
    });
    const fuel = exported.categories.find((category) => category.name === "Fuel");
    expect(fuel).toMatchObject({
      parentName: "Transport",
      monthlyBudget: 300,
      description: "Gas stations",
    });
    expect(exported.rules).toHaveLength(2);
    expect(exported.rules).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "merchant", value: "Shufersal", categoryName: "Food" }),
        expect.objectContaining({ field: "account", value: "Visa 1234", categoryName: "Fuel" }),
      ]),
    );
    expect(exported.checksum).toBe(sharedConfigChecksum(exported));
    expect(parseSharedConfig(exported)).toEqual(exported);
  });

  it("rejects tampered, malformed, unsafe or oversized snapshots", () => {
    expect(() => parseSharedConfig({ ...exported, checksum: "0".repeat(64) })).toThrow(/checksum/);
    expect(() =>
      parseSharedConfig({
        ...sign({
          categories: [{ ...exported.categories[0]!, color: "red" }],
          rules: [],
        }),
      }),
    ).toThrow(/color/);
    expect(() =>
      parseSharedConfig(
        sign({
          categories: exported.categories,
          rules: [
            {
              field: "merchant",
              op: "regex",
              value: "(",
              categoryName: "Food",
              kind: null,
            },
          ],
        }),
      ),
    ).toThrow(/regex/);
    expect(() =>
      parseSharedConfig(
        sign({
          categories: exported.categories,
          rules: [
            {
              field: "merchant",
              op: "contains",
              value: "Shop",
              categoryName: "Missing",
              kind: null,
            },
          ],
        }),
      ),
    ).toThrow(/unknown category/);
    expect(() =>
      parseSharedConfig(
        sign({
          categories: [exported.categories[0]!, { ...exported.categories[1]!, name: "food" }],
          rules: [],
        }),
      ),
    ).toThrow(/duplicate/);
    expect(() =>
      parseSharedConfig(
        sign({
          categories: [
            { ...exported.categories[0]!, name: "Grand" },
            { ...exported.categories[0]!, name: "Mid", parentName: "Grand" },
            { ...exported.categories[0]!, name: "Low", parentName: "Mid" },
          ],
          rules: [],
        }),
      ),
    ).toThrow(/two levels/);
    expect(() => parseSharedConfig({ ...exported, format: "other" })).toThrow(/format/);
    expect(() => parseSharedConfig(null)).toThrow(/JSON object/);
  });

  it("previews an import without writing and applies it into another workspace", async () => {
    const preview = await previewSharedConfigImport(client, "2", exported);
    expect(preview.totals).toMatchObject({ add: 7, update: 0, skip: 0, conflicts: 0 });
    expect(preview.categories.add.sort()).toEqual(["Food", "Fuel", "Transport"]);
    expect(preview.rules.add).toBe(2);
    expect(preview.budgets.add).toHaveLength(2);
    expect((await exportSharedConfig(client, "2")).categories).toEqual([]);

    const result = await applySharedConfigImport(client, "2", exported, "add-only", "tester");
    expect(result.applied).toEqual({
      categoriesAdded: 3,
      categoriesUpdated: 0,
      rulesAdded: 2,
      budgetsAdded: 2,
      budgetsUpdated: 0,
    });
    const imported = await exportSharedConfig(client, "2");
    expect(imported.categories.map((category) => category.name).sort()).toEqual([
      "Food",
      "Fuel",
      "Transport",
    ]);
    expect(imported.categories.find((category) => category.name === "Fuel")).toMatchObject({
      parentName: "Transport",
      monthlyBudget: 300,
    });
    expect(imported.rules).toHaveLength(2);
    expect(imported.rules.map((rule) => rule.categoryName).sort()).toEqual(["Food", "Fuel"]);
    // Applying the same snapshot again is a no-op under add-only.
    const second = await applySharedConfigImport(client, "2", exported, "add-only", "tester");
    expect(second.applied).toEqual({
      categoriesAdded: 0,
      categoriesUpdated: 0,
      rulesAdded: 0,
      budgetsAdded: 0,
      budgetsUpdated: 0,
    });
    expect(second.changes.totals.add).toBe(0);
    expect(second.changes.totals.skip).toBeGreaterThan(0);
    expect((await exportSharedConfig(client, "2")).categories).toHaveLength(3);
    const auditRow = await client.get<{ actor: string; after_json: unknown }>(
      "SELECT actor, after_json FROM audit_log WHERE workspace_id = 2 AND action = 'shared_config.import' ORDER BY id ASC LIMIT 1",
    );
    expect(auditRow?.after_json).toMatchObject({
      mode: "add-only",
      applied: { categoriesAdded: 3, rulesAdded: 2, budgetsAdded: 2 },
    });
  });

  it("never overwrites in add-only mode and updates editable fields only in prefer-import", async () => {
    const changed = sign({
      categories: exported.categories.map((category) =>
        category.name === "Food"
          ? {
              ...category,
              color: "#bf9ed9",
              description: "Imported description",
              monthlyBudget: 2000,
            }
          : category,
      ),
      rules: [
        ...exported.rules,
        {
          field: "merchant",
          op: "equals",
          value: "Pizza Place",
          categoryName: "Food",
          kind: null,
        },
      ],
    });
    const dry = await previewSharedConfigImport(client, "2", changed, "add-only");
    expect(dry.categories.conflicts).toEqual([
      { name: "Food", fields: expect.arrayContaining(["color", "description"]) },
    ]);
    expect(dry.budgets.skip).toBeGreaterThan(0);
    expect(dry.rules.add).toBe(1);

    const kept = await applySharedConfigImport(client, "2", changed, "add-only", "tester");
    expect(kept.applied.categoriesUpdated).toBe(0);
    expect(kept.applied.rulesAdded).toBe(1);
    expect(
      (await exportSharedConfig(client, "2")).categories.find((c) => c.name === "Food"),
    ).toMatchObject({
      color: "#a4c386",
      description: "Groceries and eating out",
      monthlyBudget: 1500.5,
    });

    const preferred = sign({
      categories: exported.categories.map((category) =>
        category.name === "Food"
          ? {
              ...category,
              color: "#bf9ed9",
              description: "Imported description",
              monthlyBudget: 2000,
            }
          : category,
      ),
      rules: exported.rules,
    });
    const outcome = await applySharedConfigImport(
      client,
      "2",
      preferred,
      "prefer-import",
      "tester",
    );
    expect(outcome.applied.categoriesUpdated).toBe(1);
    expect(outcome.applied.budgetsUpdated).toBe(1);
    const updated = (await exportSharedConfig(client, "2")).categories.find(
      (c) => c.name === "Food",
    );
    expect(updated).toMatchObject({
      color: "#bf9ed9",
      description: "Imported description",
      monthlyBudget: 2000,
    });

    // Kind changes are an identity conflict and are never applied, even in prefer-import.
    const localAfter = await exportSharedConfig(client, "2");
    const identity = sign({
      categories: localAfter.categories.map((category) =>
        category.name === "Food" ? { ...category, kind: "income" as const } : category,
      ),
      rules: [],
    });
    const identityPreview = await previewSharedConfigImport(client, "2", identity, "prefer-import");
    expect(identityPreview.categories.conflicts).toEqual([{ name: "Food", fields: ["identity"] }]);
    const identityApply = await applySharedConfigImport(
      client,
      "2",
      identity,
      "prefer-import",
      "tester",
    );
    expect(identityApply.applied.categoriesUpdated).toBe(0);
    expect(
      (await exportSharedConfig(client, "2")).categories.find((c) => c.name === "Food")?.kind,
    ).toBe("expense");
  });

  it("serves export to every member and preview/apply only to admins and editors", async () => {
    const route = await import("@/app/api/v3/shared-config/route");
    const previewRoute = await import("@/app/api/v3/shared-config/preview/route");
    const applyRoute = await import("@/app/api/v3/shared-config/apply/route");

    const listed = await callRoute(route.GET, "/api/v3/shared-config", {
      headers: headers(viewerToken),
    });
    expect(listed.status).toBe(200);
    const snapshot = await readJson<SharedConfigSnapshot>(listed);
    expect(snapshot.categories).toHaveLength(3);
    expect(snapshot.checksum).toBe(sharedConfigChecksum(snapshot));

    const viewerPreview = await callRoute(previewRoute.POST, "/api/v3/shared-config/preview", {
      method: "POST",
      headers: headers(viewerToken),
      body: { snapshot },
    });
    expect(viewerPreview.status).toBe(403);

    const editorPreview = await callRoute(previewRoute.POST, "/api/v3/shared-config/preview", {
      method: "POST",
      headers: headers(editorToken),
      body: { snapshot, mode: "add-only" },
    });
    expect(editorPreview.status).toBe(200);
    expect((await readJson<{ totals: { add: number } }>(editorPreview)).totals.add).toBe(0);

    const apply = await callRoute(applyRoute.POST, "/api/v3/shared-config/apply", {
      method: "POST",
      headers: headers(editorToken),
      body: { snapshot, mode: "add-only" },
    });
    expect(apply.status).toBe(200);
    expect((await readJson<{ applied: { categoriesAdded: number } }>(apply)).applied).toEqual({
      categoriesAdded: 0,
      categoriesUpdated: 0,
      rulesAdded: 0,
      budgetsAdded: 0,
      budgetsUpdated: 0,
    });

    const crossWorkspace = await callRoute(applyRoute.POST, "/api/v3/shared-config/apply", {
      method: "POST",
      headers: headers(editorToken, "2"),
      body: { snapshot },
    });
    expect(crossWorkspace.status).toBe(403);

    const adminPreview = await callRoute(previewRoute.POST, "/api/v3/shared-config/preview", {
      method: "POST",
      headers: headers(adminToken, "2"),
      body: { snapshot },
    });
    expect(adminPreview.status).toBe(200);

    const badChecksum = await callRoute(previewRoute.POST, "/api/v3/shared-config/preview", {
      method: "POST",
      headers: headers(editorToken),
      body: { snapshot: { ...snapshot, checksum: "0".repeat(64) } },
    });
    expect(badChecksum.status).toBe(400);
    const badMode = await callRoute(previewRoute.POST, "/api/v3/shared-config/preview", {
      method: "POST",
      headers: headers(editorToken),
      body: { snapshot, mode: "replace-everything" },
    });
    expect(badMode.status).toBe(400);
    const notObject = await callRoute(applyRoute.POST, "/api/v3/shared-config/apply", {
      method: "POST",
      headers: headers(editorToken),
      body: ["not", "an", "object"],
    });
    expect(notObject.status).toBe(400);
  });
});
