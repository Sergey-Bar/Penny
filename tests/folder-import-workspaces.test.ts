import { afterAll, beforeAll, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
let lib: typeof import("@/server/lib/folder-import");

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-folder-ws-"));
  pg = await createTestDatabase("penny_folder_ws");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Default', 'default') ON CONFLICT DO NOTHING",
  );
  await pg.owner.query(
    "SELECT setval(pg_get_serial_sequence('workspaces', 'id'), GREATEST((SELECT MAX(id) FROM workspaces), 1))",
  );
  lib = await import("@/server/lib/folder-import");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

it("matches a workspace by name or workspace-<id>, and leaves account folders alone", () => {
  const ws = [
    { id: 1, name: "Default" },
    { id: 2, name: "Family" },
  ];
  expect(lib.workspaceForFolder("family", ws)).toBe(2);
  expect(lib.workspaceForFolder("Workspace-2", ws)).toBe(2);
  expect(lib.workspaceForFolder("workspace-99", ws)).toBeNull();
  expect(lib.workspaceForFolder("max (1234)", ws)).toBeUndefined();
});

it("imports each workspace subfolder into its own workspace", async () => {
  const first = (await pg.owner.query("SELECT id::text AS id FROM workspaces ORDER BY id LIMIT 1"))
    .rows[0].id as string;
  const family = Number(
    (
      await pg.owner.query(
        "INSERT INTO workspaces (name, slug) VALUES ('Family', 'family') RETURNING id::text AS id",
      )
    ).rows[0].id,
  );
  const dir = lib.defaultImportDir();
  const csv = (what: string, amount: number) =>
    `\u05ea\u05d0\u05e8\u05d9\u05da,\u05ea\u05d9\u05d0\u05d5\u05e8,\u05d7\u05d5\u05d1\u05d4,\u05d6\u05db\u05d5\u05ea\n01/02/2024,${what},${amount},\n`;
  const put = (rel: string, body: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  };
  put("root.csv", csv("root", 11));
  put("FAMILY/loose.csv", csv("loose", 22));
  put("family/card (777)/card.csv", csv("card", 33));
  put(`workspace-${family}/byid.csv`, csv("byid", 44));
  put("workspace-999/lost.csv", csv("lost", 55));
  put("pension fund/acct.csv", csv("acct", 66));

  const config = await lib.scanImportFolder(true);
  expect(config.status).toBe("ok");

  const stored = (
    await pg.owner.query(
      `SELECT workspace_id::text AS ws, description, account_number AS account
         FROM transactions ORDER BY description`,
    )
  ).rows as { ws: string; description: string; account: string }[];
  expect(stored.map((r) => [r.description, Number(r.ws)])).toEqual([
    ["acct", Number(first)], // a plain subfolder is still an account of the default workspace
    ["byid", family],
    ["card", family],
    ["loose", family],
    ["root", Number(first)],
  ]);
  expect(stored.find((r) => r.description === "card")?.account).toBe("777");
  expect(stored.find((r) => r.description === "acct")?.account).toBe("pension fund");

  // The unknown workspace folder is neither imported nor moved, and is reported once.
  expect(fs.existsSync(path.join(dir, "workspace-999", "lost.csv"))).toBe(true);
  const again = await lib.scanImportFolder(true);
  expect(again.history.filter((h) => h.error === "unknownWorkspace")).toEqual([
    expect.objectContaining({ file: "workspace-999/", added: 0 }),
  ]);
});
