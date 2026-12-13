import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { createEmbeddedPostgres } = require("../desktop/embedded-postgres.cjs") as {
  createEmbeddedPostgres: (options: {
    resourcesPath: string;
    dataRoot: string;
    platform?: string;
    run?: (dir: string, name: string, args: string[], options?: unknown) => unknown;
  }) => {
    ensureStarted: () => Promise<{ port: number; connectionString: string }>;
    stop: () => void;
    dataDir: string;
  };
};

function fixture(platform: "win32" | "linux") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "penny-embedded-"));
  const resources = path.join(root, "resources");
  fs.mkdirSync(path.join(resources, "postgres", "bin"), { recursive: true });
  fs.writeFileSync(path.join(resources, "postgres", "bin", "initdb.exe"), "");
  const calls: { name: string; args: string[] }[] = [];
  const run = (dir: string, name: string, args: string[]) => {
    calls.push({ name, args });
    if (name === "initdb") fs.writeFileSync(path.join(args[1], "PG_VERSION"), "17");
    return { status: 0, stdout: "", stderr: "", error: null };
  };
  const dataRoot = path.join(root, "data");
  return { root, resources, calls, run, dataRoot, platform };
}

describe("embedded PostgreSQL", () => {
  it("puts the password file outside initdb's empty directory", async () => {
    const f = fixture("win32");
    const pg = createEmbeddedPostgres({
      resourcesPath: f.resources,
      dataRoot: f.dataRoot,
      platform: f.platform,
      run: f.run,
    });
    await pg.ensureStarted();
    const init = f.calls.find((call) => call.name === "initdb");
    const pwfile = init?.args[init.args.indexOf("--pwfile") + 1];
    expect(pwfile).toBe(path.join(f.dataRoot, ".pg-pwfile"));
    expect(pwfile?.startsWith(pg.dataDir + path.sep)).toBe(false);
    expect(fs.existsSync(pwfile!)).toBe(false);
    expect(fs.existsSync(path.join(pg.dataDir, "PG_VERSION"))).toBe(true);
  });

  it("does not pass a Unix socket directory on Windows", async () => {
    const f = fixture("win32");
    const pg = createEmbeddedPostgres({
      resourcesPath: f.resources,
      dataRoot: f.dataRoot,
      platform: f.platform,
      run: f.run,
    });
    await pg.ensureStarted();
    const start = f.calls.find((call) => call.name === "pg_ctl" && call.args.includes("start"));
    expect(start?.args.join(" ")).not.toContain("unix_socket_directories");
    expect(start?.args.join(" ")).toContain("listen_addresses=127.0.0.1");
  });

  it("skips initdb when a running cluster is already recorded", async () => {
    const f = fixture("win32");
    const pg = createEmbeddedPostgres({
      resourcesPath: f.resources,
      dataRoot: f.dataRoot,
      platform: f.platform,
      run: f.run,
    });
    await pg.ensureStarted();
    const initCount = f.calls.filter((call) => call.name === "initdb").length;
    await pg.ensureStarted();
    expect(f.calls.filter((call) => call.name === "initdb").length).toBe(initCount);
  });
});
