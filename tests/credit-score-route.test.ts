import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-credit-"));

let db: TestDatabase;

const req = (method: string, body?: unknown) =>
  new Request("http://127.0.0.1/api/x", {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("credit scores API", () => {
  beforeAll(async () => {
    db = await createTestDatabase("penny_credit_scores");
    process.env.PENNY_DATABASE_URL = db.url;
    delete process.env.PENNY_DATABASE_APP_URL;
    await db.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  });

  afterAll(async () => {
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    await db?.close();
    await stopSharedPostgres();
  });

  it("stores valid scores, refuses bad ones, and deletes", async () => {
    const all = await import("@/app/api/credit-scores/route");
    const one = await import("@/app/api/credit-scores/[id]/route");
    expect((await all.POST(req("POST", { date: "2026-11-01", score: 1001 }))).status).toBe(400);
    expect((await all.POST(req("POST", { date: "nope", score: 700 }))).status).toBe(400);
    for (const score of ["0x10", "1e2", "700.0", " 0x10 "])
      expect((await all.POST(req("POST", { date: "2026-11-01", score }))).status).toBe(400);
    const saved = await (
      await all.POST(req("POST", { date: "2026-11-01", score: 742, bureau: "BDI" }))
    ).json();
    expect((await (await all.GET(req("GET"))).json()).scores).toEqual([
      { id: saved.id, date: "2026-11-01", bureau: "BDI", score: 742, note: "" },
    ]);
    const ctx = { params: Promise.resolve({ id: String(saved.id) }) };
    expect((await one.DELETE(req("DELETE"), ctx)).status).toBe(200);
    expect(
      (await one.DELETE(req("DELETE"), { params: Promise.resolve({ id: String(saved.id) }) }))
        .status,
    ).toBe(404);
  });
});
