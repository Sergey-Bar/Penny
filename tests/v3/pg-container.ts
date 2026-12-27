import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import pg from "pg";

export interface TestPostgres {
  url: string;
  adminUrl: string;
  /** Present when the test started its own Docker container, so pg_dump/restore can run inside it. */
  container?: string;
  stop: () => Promise<void>;
}

function docker(args: string[], options: { allowFailure?: boolean } = {}): string {
  try {
    return execFileSync("docker", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    if (options.allowFailure) return "";
    throw error;
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

const TEST_IMAGE =
  process.env.PENNY_TEST_PG_IMAGE ?? "public.ecr.aws/docker/library/postgres:17-alpine";

export function dockerExec(container: string, args: string[]): string {
  return docker(["exec", container, ...args]);
}

/** Starts a disposable postgres:17-alpine container regardless of PENNY_TEST_PG_URL. */
export async function startDockerPostgres(): Promise<TestPostgres> {
  const isolated = process.env.PENNY_TEST_PG_ISOLATED === "1";
  const sharedName = `penny-test-shared-${crypto
    .createHash("sha1")
    .update(process.cwd())
    .digest("hex")
    .slice(0, 12)}`;
  const name = isolated ? `penny-v3-test-${process.pid}-${Date.now()}` : sharedName;
  const existing = isolated
    ? ""
    : docker(["inspect", "-f", "{{.State.Running}}", name], { allowFailure: true });
  if (existing !== "true") {
    try {
      docker([
        "run",
        "-d",
        "--rm",
        "--name",
        name,
        "-e",
        "POSTGRES_PASSWORD=penny",
        "-e",
        "POSTGRES_DB=penny",
        "-p",
        "127.0.0.1::5432",
        TEST_IMAGE,
      ]);
    } catch (error) {
      let running = "";
      for (let attempt = 0; attempt < 200; attempt += 1) {
        running = isolated
          ? ""
          : docker(["inspect", "-f", "{{.State.Running}}", name], { allowFailure: true });
        if (running === "true") break;
        await sleep(250);
      }
      if (running !== "true") {
        throw new Error(
          "Penny v3 database tests need Docker (public.ecr.aws/docker/library/postgres:17-alpine) or PENNY_TEST_PG_URL. " +
            `Docker error: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  const portLine = docker(["port", name, "5432/tcp"]);
  const port = portLine.split(":").pop();
  if (!port) throw new Error(`[v3-test] could not read the published port: ${portLine}`);

  let ready = false;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const status = docker(["exec", name, "pg_isready", "-U", "postgres", "-d", "postgres"], {
      allowFailure: true,
    });
    if (status.includes("accepting connections")) {
      ready = true;
      break;
    }
    await sleep(500);
  }
  if (!ready) {
    const logs = docker(["logs", name], { allowFailure: true });
    await stopTestPostgres(name);
    throw new Error(`[v3-test] PostgreSQL did not become ready. Logs:\n${logs}`);
  }

  const adminUrl = `postgres://postgres:penny@127.0.0.1:${port}/postgres`;
  return {
    url: `postgres://postgres:penny@127.0.0.1:${port}/penny`,
    adminUrl,
    container: name,
    stop: async () => {
      if (isolated) await stopTestPostgres(name);
    },
  };
}

export async function startTestPostgres(): Promise<TestPostgres> {
  const provided = process.env.PENNY_TEST_PG_URL;
  if (provided) {
    return { url: provided, adminUrl: provided, stop: async () => {} };
  }
  return startDockerPostgres();
}

async function stopTestPostgres(name: string): Promise<void> {
  try {
    execFileSync("docker", ["rm", "-f", name], { stdio: "ignore" });
  } catch {
    // Already gone.
  }
}

export async function createDatabase(
  adminUrl: string,
  name: string,
  template?: string,
): Promise<string> {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`invalid database name: ${name}`);
  if (template && !/^[a-z_][a-z0-9_]*$/.test(template))
    throw new Error(`invalid template name: ${template}`);
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(
      template ? `CREATE DATABASE "${name}" TEMPLATE "${template}"` : `CREATE DATABASE "${name}"`,
    );
  } finally {
    await admin.end();
  }
  const parsed = new URL(adminUrl);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

export async function dropDatabase(adminUrl: string, name: string): Promise<void> {
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  } finally {
    await admin.end();
  }
}
