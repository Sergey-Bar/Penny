"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const LOG_ROTATE_BYTES = 5 * 1024 * 1024;

function resolveBinDir(resourcesPath, platform = process.platform, arch = process.arch) {
  const candidates = [
    path.join(resourcesPath, "postgres", `${platform}-${arch}`, "bin"),
    path.join(resourcesPath, "postgres", "bin"),
  ];
  return (
    candidates.find((candidate) =>
      fs.existsSync(path.join(candidate, executableName("initdb", platform))),
    ) ?? null
  );
}

function executableName(name, platform = process.platform) {
  return platform === "win32" ? `${name}.exe` : name;
}

function run(binDir, name, args, options = {}) {
  const executable = path.join(binDir, executableName(name));
  const result = spawnSync(executable, args, {
    encoding: "utf8",
    windowsHide: true,
    timeout: options.timeout ?? 120_000,
    env: { ...process.env, ...(options.env ?? {}) },
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    error: result.error ?? null,
  };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(dir, 0o700);
  } catch {
    // Best effort on filesystems without POSIX modes.
  }
}

function readOwnerOnly(file) {
  try {
    return fs.readFileSync(file, "utf8").trim();
  } catch {
    return "";
  }
}

function writeOwnerOnly(file, value) {
  fs.writeFileSync(file, value, { mode: 0o600, encoding: "utf8" });
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // Best effort on Windows.
  }
}

function fileStore(dir) {
  return {
    get(name) {
      const value = readOwnerOnly(path.join(dir, name));
      return value || null;
    },
    set(name, value) {
      writeOwnerOnly(path.join(dir, name), value);
    },
    delete(name) {
      fs.rmSync(path.join(dir, name), { force: true });
    },
  };
}

function createEmbeddedPostgres(options = {}) {
  const resourcesPath = options.resourcesPath ?? process.resourcesPath;
  const explicitBinDir =
    typeof options.binDir === "string" && options.binDir ? options.binDir : null;
  const dataRoot = options.dataRoot;
  const platform = options.platform ?? process.platform;
  const runner = options.run ?? run;
  const store = options.secretStore ?? fileStore(dataRoot);
  const safeStorage = options.safeStorage ?? null;
  const logger = options.logger ?? (() => {});
  if (!dataRoot) throw new Error("embedded PostgreSQL needs a dataRoot");

  const dataDir = path.join(dataRoot, "postgres");
  const logFile = path.join(dataDir, "postgres.log");
  const connectionFile = path.join(dataRoot, "postgres-connection.json");
  const passwordName = "postgres-password";

  function binDir() {
    if (explicitBinDir) {
      const direct = fs.existsSync(path.join(explicitBinDir, executableName("initdb", platform)))
        ? explicitBinDir
        : path.join(explicitBinDir, "bin");
      if (fs.existsSync(path.join(direct, executableName("initdb", platform)))) return direct;
    }
    const dir = resolveBinDir(resourcesPath, platform);
    if (!dir) {
      throw new Error(
        "The bundled PostgreSQL binaries are missing. Reinstall the desktop app or use the Core Server profile.",
      );
    }
    return dir;
  }

  function password() {
    const existing = store.get(passwordName);
    if (existing) return existing;
    const generated = crypto.randomBytes(32).toString("hex");
    store.set(passwordName, generated);
    return generated;
  }

  function rotateLog() {
    try {
      if (fs.statSync(logFile).size > LOG_ROTATE_BYTES) {
        fs.renameSync(logFile, `${logFile}.1`);
      }
    } catch {
      // No log yet.
    }
  }

  function connectionString(port) {
    return `postgres://penny:${encodeURIComponent(password())}@127.0.0.1:${port}/penny`;
  }

  const api = {
    dataDir,
    binDir,
    async ensureStarted() {
      ensureDir(dataDir);
      rotateLog();
      const dir = binDir();
      if (fs.existsSync(path.join(dataDir, "PG_VERSION")) && fs.existsSync(connectionFile)) {
        try {
          const info = JSON.parse(fs.readFileSync(connectionFile, "utf8"));
          const ready = runner(dir, "pg_isready", [
            "-h",
            "127.0.0.1",
            "-p",
            String(info.port),
            "-U",
            "penny",
          ]);
          if (ready.status === 0) {
            return { port: info.port, connectionString: connectionString(info.port) };
          }
        } catch {
          // A corrupt marker is replaced by a normal start.
        }
      }
      if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
        // initdb insists on an empty directory; a failed first start may have left a log there.
        fs.rmSync(dataDir, { recursive: true, force: true });
        ensureDir(dataDir);
        const pwfile = path.join(dataRoot, ".pg-pwfile");
        writeOwnerOnly(pwfile, password());
        try {
          const init = runner(
            dir,
            "initdb",
            [
              "-D",
              dataDir,
              "-U",
              "penny",
              "--pwfile",
              pwfile,
              "--auth-host=scram-sha-256",
              "--auth-local=trust",
              "--encoding=UTF8",
              "--locale=C",
            ],
            { timeout: 180_000 },
          );
          if (init.status !== 0) {
            throw new Error(`initdb failed: ${init.stderr || init.stdout || init.error}`);
          }
        } finally {
          fs.rmSync(pwfile, { force: true });
        }
      }

      const port = options.port ?? (await freePort());
      const socketOption = platform === "win32" ? "" : " -c unix_socket_directories=''";
      const start = runner(
        dir,
        "pg_ctl",
        [
          "-D",
          dataDir,
          "-l",
          logFile,
          "-o",
          `-p ${port} -c listen_addresses=127.0.0.1${socketOption}`,
          "-w",
          "start",
        ],
        { timeout: 60_000 },
      );
      if (start.status !== 0) {
        throw new Error(`PostgreSQL did not start: ${start.stderr || start.stdout || start.error}`);
      }

      const ready = runner(dir, "pg_isready", [
        "-h",
        "127.0.0.1",
        "-p",
        String(port),
        "-U",
        "penny",
      ]);
      if (ready.status !== 0) {
        throw new Error(`PostgreSQL is not ready: ${ready.stderr || ready.stdout}`);
      }

      const created = runner(
        dir,
        "createdb",
        ["-h", "127.0.0.1", "-p", String(port), "-U", "penny", "penny"],
        {
          env: { PGPASSWORD: password() },
        },
      );
      if (created.status !== 0 && !/already exists/i.test(created.stderr)) {
        logger(`createdb reported: ${created.stderr.trim()}`);
      }

      writeOwnerOnly(
        connectionFile,
        JSON.stringify({ port, dataDir, startedAt: new Date().toISOString() }),
      );
      return { port, connectionString: connectionString(port) };
    },
    stop() {
      const dir = binDir();
      const result = runner(dir, "pg_ctl", ["-D", dataDir, "-m", "fast", "-w", "stop"], {
        timeout: 60_000,
      });
      if (result.status !== 0 && !/not running/i.test(result.stderr)) {
        throw new Error(`PostgreSQL did not stop: ${result.stderr || result.stdout}`);
      }
    },
    status() {
      const dir = binDir();
      const result = runner(dir, "pg_ctl", ["-D", dataDir, "status"]);
      return result.status === 0;
    },
    backup(target) {
      const dir = binDir();
      const info = JSON.parse(fs.readFileSync(connectionFile, "utf8"));
      ensureDir(path.dirname(target));
      const result = runner(
        dir,
        "pg_dump",
        ["-h", "127.0.0.1", "-p", String(info.port), "-U", "penny", "-Fc", "-f", target, "penny"],
        { env: { PGPASSWORD: password() }, timeout: 300_000 },
      );
      if (result.status !== 0) {
        throw new Error(`pg_dump failed: ${result.stderr || result.stdout}`);
      }
      try {
        fs.chmodSync(target, 0o600);
      } catch {
        // Best effort.
      }
      return target;
    },
    async rotatePassword() {
      const old = password();
      const next = crypto.randomBytes(32).toString("hex");
      const info = JSON.parse(fs.readFileSync(connectionFile, "utf8"));
      const dir = binDir();
      const result = runner(
        dir,
        "psql",
        [
          "-h",
          "127.0.0.1",
          "-p",
          String(info.port),
          "-U",
          "penny",
          "-d",
          "penny",
          "-c",
          `ALTER ROLE penny PASSWORD '${next}'`,
        ],
        { env: { PGPASSWORD: old } },
      );
      if (result.status !== 0)
        throw new Error(`password rotation failed: ${result.stderr || result.stdout}`);
      store.set(passwordName, next);
      return true;
    },
    /**
     * Dumps the cluster into data/backups/postgres before the server (and its migrations) runs.
     * Skipped when a dump under maxAgeMs exists and the app version is unchanged; keeps the newest
     * `keep` dumps. Returns the new dump's path, or null when skipped.
     */
    /** Verifies a dump is a readable PostgreSQL custom-format archive (not empty or truncated). */
    verifyBackup(file) {
      let size = 0;
      try {
        size = fs.statSync(file).size;
      } catch {
        return false;
      }
      if (size <= 0) return false;
      const dir = binDir();
      const result = runner(dir, "pg_restore", ["--list", file], { timeout: 60_000 });
      return result.status === 0 && result.stdout.trim().length > 0;
    },
    snapshot({
      version,
      keep = 7,
      maxAgeMs = 20 * 60 * 60 * 1000,
      now = Date.now(),
      force = false,
    } = {}) {
      const dir = path.join(dataRoot, "backups", "postgres");
      ensureDir(dir);
      const marker = path.join(dir, "last-version.txt");
      const dumps = () =>
        fs
          .readdirSync(dir)
          .filter((name) => /^penny-pg-.*\.dump$/.test(name))
          .sort();
      const newest = dumps().at(-1);
      const fresh = newest && now - fs.statSync(path.join(dir, newest)).mtimeMs < maxAgeMs;
      let lastVersion = null;
      try {
        lastVersion = fs.readFileSync(marker, "utf8").trim();
      } catch {
        // First snapshot.
      }
      if (!force && fresh && lastVersion === String(version)) return null;
      const stamp = new Date(now).toISOString().replace(/[:.]/g, "-");
      const target = path.join(dir, `penny-pg-${stamp}.dump`);
      const partial = `${target}.partial`;
      try {
        api.backup(partial);
        if (!api.verifyBackup(partial)) {
          throw new Error("pre-migration backup verification failed (pg_restore --list)");
        }
        fs.renameSync(partial, target);
      } finally {
        fs.rmSync(partial, { force: true });
      }
      fs.writeFileSync(marker, String(version));
      for (const old of dumps().slice(0, -keep)) fs.rmSync(path.join(dir, old), { force: true });
      return target;
    },
    safeStorage,
  };
  return api;
}

module.exports = { createEmbeddedPostgres, resolveBinDir, freePort, LOG_ROTATE_BYTES };
