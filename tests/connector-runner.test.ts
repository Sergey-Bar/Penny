import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listLocalConnectors, runLocalConnector } from "@/server/connectors/runner";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "penny-connectors-"));
const before = process.env.PENNY_CONNECTORS_DIR;

function install(id: string, manifest: unknown, code?: string) {
  fs.mkdirSync(path.join(root, id), { recursive: true });
  fs.writeFileSync(
    path.join(root, id, "manifest.json"),
    typeof manifest === "string" ? manifest : JSON.stringify(manifest),
  );
  if (code) fs.writeFileSync(path.join(root, id, "main.mjs"), code);
}

beforeAll(() => {
  process.env.PENNY_CONNECTORS_DIR = root;
  const entry = "main.mjs";
  const usesFetch = "export const run = (input, context) => context.fetch('data:text/plain,hi')";
  install(
    "echo",
    { id: "echo", entry, name: "Echo", version: "1.0.0", permissions: ["read", 5] },
    "export const run = (input, context) => ({ ...input, permissions: context.permissions })",
  );
  install("offline", { id: "offline", entry }, usesFetch);
  install("online", { id: "online", entry, permissions: ["network"] }, usesFetch);
  install("slow", { id: "slow", entry }, "export const run = () => new Promise(() => {})");
  install("empty", { id: "empty", entry }, "export const other = 1");
  install("remote", { id: "remote", entry: "https://example.com/x.mjs" });
  install("escape", { id: "escape", entry: "../echo/main.mjs" });
  install("absolute", { id: "absolute", entry: path.join(root, "echo", "main.mjs") });
  install("missing", { id: "missing", entry: "none.mjs" });
  install("bad id", { id: "bad id", entry });
  install("renamed", { id: "other", entry });
  install("broken", "{");
  fs.mkdirSync(path.join(root, "no-manifest"));
});

afterAll(() => {
  if (before === undefined) delete process.env.PENNY_CONNECTORS_DIR;
  else process.env.PENNY_CONNECTORS_DIR = before;
});

describe("local connector runner", () => {
  it("lists valid manifests with defaults and skips broken ones", () => {
    const list = listLocalConnectors();
    expect(list.find((c) => c.id === "echo")).toMatchObject({
      name: "Echo",
      permissions: ["read"],
    });
    expect(list.find((c) => c.id === "offline")).toMatchObject({
      name: "offline",
      version: "0.0.0",
      permissions: [],
    });
    const ids = list.map((c) => c.id);
    for (const id of ["renamed", "other", "broken", "no-manifest"]) expect(ids).not.toContain(id);
    process.env.PENNY_CONNECTORS_DIR = path.join(root, "nowhere");
    expect(listLocalConnectors()).toEqual([]);
    process.env.PENNY_CONNECTORS_DIR = root;
  });

  it("passes the input and only the declared permissions", async () => {
    expect(await runLocalConnector("echo", { a: 1 })).toEqual({ a: 1, permissions: ["read"] });
    expect(await runLocalConnector("online", {})).toBeInstanceOf(Response);
    await expect(runLocalConnector("offline", {})).rejects.toThrow("Network permission");
  });

  it.each([
    ["unknown", "not installed"],
    ["remote", "Remote connector code"],
    ["escape", "escapes its folder"],
    ["absolute", "Invalid connector entry"],
    ["missing", "is missing"],
    ["bad id", "Invalid connector id"],
    ["empty", "must export run"],
  ])("refuses %s", async (id, message) => {
    await expect(runLocalConnector(id, {})).rejects.toThrow(message);
  });

  it("stops waiting for a connector that never finishes", async () => {
    await expect(runLocalConnector("slow", {}, { timeoutMs: 20 })).rejects.toThrow("timed out");
  });
});
