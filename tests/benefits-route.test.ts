import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let GET: (request: Request) => Promise<Response>;
let testDb: TestDatabase;
let emptyWorkspace = 0;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-benefits-route-"));
  testDb = await createTestDatabase("penny_benefits_route");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  const db = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db.getDb());
  const workspaces = await import("@/server/db/queries/workspaces");
  emptyWorkspace = workspaces.createWorkspace("Empty").id;
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Empty', 'empty')",
    [emptyWorkspace],
  );
  ({ GET } = await import("@/app/api/suggestions/route"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("GET /api/suggestions benefits contract", () => {
  it("returns the benefit matches array", async () => {
    const response = await GET(
      new Request("http://localhost/api/suggestions", {
        headers: { "x-workspace-id": "1" },
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      benefitMatches?: unknown[];
      benefitPersonalization?: boolean;
    };
    expect(Array.isArray(body.benefitMatches)).toBe(true);
    expect(body.benefitPersonalization).toBe(true);
  });

  it("answers an empty household with an empty list, not an error", async () => {
    const response = await GET(
      new Request("http://localhost/api/suggestions", {
        headers: { "x-workspace-id": String(emptyWorkspace) },
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { benefitMatches?: unknown[] };
    expect(body.benefitMatches).toEqual([]);
  });
});
