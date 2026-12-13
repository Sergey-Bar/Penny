import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { afterEach, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { createEmbeddedPostgres } = require("../desktop/embedded-postgres.cjs") as {
  createEmbeddedPostgres: (options: Record<string, unknown>) => {
    ensureStarted: () => Promise<{ port: number; connectionString: string }>;
    stop: () => void;
    backup: (target: string) => string;
    dataDir: string;
  };
};

const tmpDirs: string[] = [];

function fixture(options: { binaries?: boolean } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "penny-embedded-pg-"));
  tmpDirs.push(root);
  const bin = path.join(root, "postgres", "bin");
  fs.mkdirSync(bin, { recursive: true });
  if (options.binaries !== false) {
    for (const name of ["initdb", "pg_ctl", "pg_isready", "createdb", "pg_dump", "psql"]) {
      fs.writeFileSync(path.join(bin, process.platform === "win32" ? `${name}.exe` : name), "");
    }
  }
  const calls: { name: string; args: string[] }[] = [];
  const runner = (binDir: string, name: string, args: string[]) => {
    calls.push({ name, args });
    if (name === "initdb") {
      const dataDir = args[args.indexOf("-D") + 1];
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(path.join(dataDir, "PG_VERSION"), "17\n");
    }
    return { status: 0, stdout: "", stderr: "", error: null };
  };
  return {
    root,
    calls,
    runner,
    dataRoot: path.join(root, "data"),
  };
}

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("embedded PostgreSQL lifecycle", () => {
  it("initializes once, starts on loopback and creates the database", async () => {
    const f = fixture();
    const pg = createEmbeddedPostgres({
      resourcesPath: f.root,
      dataRoot: f.dataRoot,
      run: f.runner,
      port: 55433,
    });

    const first = await pg.ensureStarted();
    expect(first.port).toBe(55433);
    expect(first.connectionString).toMatch(
      /^postgres:\/\/penny:[0-9a-f]{64}@127\.0\.0\.1:55433\/penny$/,
    );
    expect(f.calls.map((call) => call.name)).toEqual([
      "initdb",
      "pg_ctl",
      "pg_isready",
      "createdb",
    ]);
    const init = f.calls[0];
    expect(init.args).toContain("--auth-host=scram-sha-256");
    expect(init.args).toContain("--auth-local=trust");
    expect(fs.existsSync(path.join(f.dataRoot, "postgres", ".pwfile"))).toBe(false);
    expect(fs.existsSync(path.join(f.dataRoot, "postgres", "PG_VERSION"))).toBe(true);

    f.calls.length = 0;
    const second = await pg.ensureStarted();
    expect(second.port).toBe(55433);
    expect(f.calls.map((call) => call.name)).toEqual(["pg_isready"]);
  });

  it("writes an encrypted-format dump and stops cleanly", async () => {
    const f = fixture();
    const pg = createEmbeddedPostgres({
      resourcesPath: f.root,
      dataRoot: f.dataRoot,
      run: f.runner,
      port: 55434,
    });
    await pg.ensureStarted();
    const target = path.join(f.root, "backups", "before-migration.dump");
    expect(pg.backup(target)).toBe(target);
    expect(f.calls.some((call) => call.name === "pg_dump" && call.args.includes("-Fc"))).toBe(true);
    pg.stop();
    expect(f.calls.some((call) => call.name === "pg_ctl" && call.args.includes("stop"))).toBe(true);
  });

  it("fails with the Core Server fallback message when the bundle is missing", async () => {
    const f = fixture({ binaries: false });
    const pg = createEmbeddedPostgres({
      resourcesPath: f.root,
      dataRoot: f.dataRoot,
      run: f.runner,
      port: 55435,
    });
    await expect(pg.ensureStarted()).rejects.toThrow(/Core Server profile/);
  });
});
