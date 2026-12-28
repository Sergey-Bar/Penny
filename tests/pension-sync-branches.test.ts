import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// L1: pension sync orchestration, with the scraper packages, browser-side custom scrapers and
// the database boundary mocked. A real PostgreSQL schema keeps the SQL branches honest.
const libraryScrape = vi.hoisted(() => vi.fn());
const customScrape = vi.hoisted(() => vi.fn());
vi.mock("israeli-pension-scrapers", () => ({ scrapePension: libraryScrape }));
vi.mock("@/server/pension/custom-scrapers", () => ({ scrapeCustom: customScrape }));

// The orchestrator's real deadline is ten minutes. The wrapper keeps the real behaviour for every
// test except the one that proves the timeout branch, where it returns the fallback immediately.
const deadline = vi.hoisted(() => ({ mode: "real" as "real" | "timeout", lastMs: 0 }));
vi.mock("@/lib/sync-schedule", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/sync-schedule")>();
  return {
    ...actual,
    withDeadline: <T>(work: Promise<T>, ms: number, fallback: () => T): Promise<T> => {
      deadline.lastMs = ms;
      if (deadline.mode === "timeout") return Promise.resolve(fallback());
      return actual.withDeadline(work, ms, fallback);
    },
  };
});

import { SYNC_ERRORS } from "@/lib/sync-errors";
import type { ScrapedAccount, ScrapeOutcome } from "@/server/pension/parsers";
import { cancelOtpRequest, deliverOtp } from "@/server/sync/otp-bridge";
import { closeV3Databases } from "@/server/v3/db";
import {
  clearAllSyncLogs,
  deletePensionConnection,
  getPensionCredentials,
  listAllSyncLogs,
  listPensionConnections,
  listWorkspacePensionConnections,
  otpKey,
  replacePensionAssets,
  savePensionConnection,
  startPensionSync,
  syncWorkspacePensionsSequential,
} from "@/server/pension/sync";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_pension_sync_branches");
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

afterAll(async () => {
  delete process.env.PENNY_DATABASE_URL;
  await closeV3Databases();
  await testDb?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  vi.clearAllMocks();
  libraryScrape.mockReset();
  customScrape.mockReset();
  deadline.mode = "real";
  deadline.lastMs = 0;
  await testDb.owner.query(`
    DELETE FROM asset_snapshots;
    DELETE FROM assets;
    DELETE FROM pension_sync_logs;
    DELETE FROM pension_connections;
    DELETE FROM transactions;
    DELETE FROM sync_runs;
    DELETE FROM workspace_settings WHERE key = 'logs_cleared_at';
  `);
});

const acct = (
  accountNumber: string,
  balance: number | undefined,
  extra: Partial<ScrapedAccount> = {},
): ScrapedAccount => ({
  accountNumber,
  label: `product ${accountNumber}`,
  balance,
  currency: "ILS",
  transactions: [],
  ...extra,
});

const success = (accounts: ScrapedAccount[]): ScrapeOutcome => ({ success: true, accounts });
const failure = (extra: Partial<ScrapeOutcome>): ScrapeOutcome => ({
  success: false,
  accounts: [],
  ...extra,
});

const addConnection = async (
  fund: Parameters<typeof savePensionConnection>[1] = "excellence",
  credentials: Parameters<typeof savePensionConnection>[2] = { username: "u", password: "p" },
  options: Parameters<typeof savePensionConnection>[3] = {},
) => (await savePensionConnection(1, fund, credentials, options)).id;

const waitState = async (id: number, state: string) => {
  await vi.waitFor(async () => {
    const rows = await listPensionConnections(1);
    expect(rows.find((c) => c.id === id)?.state, `connection ${id} did not reach ${state}`).toBe(
      state,
    );
  });
};

const logFor = async (id: number) =>
  testDb.owner.get<{
    status: string;
    message: string | null;
    count: number | null;
    completedAt: string | null;
  }>(
    `SELECT status, message, accounts_count::int AS count,
            to_char(completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "completedAt"
       FROM pension_sync_logs WHERE connection_id = $1 ORDER BY id DESC LIMIT 1`,
    [id],
  );

describe("pension connection CRUD", () => {
  it("updates an existing connection, trims its label and clears the old session and error", async () => {
    const id = await addConnection(
      "excellence",
      { username: "u", password: "p" },
      { label: " Old " },
    );
    await testDb.owner.query(
      `UPDATE pension_connections
          SET last_error = 'boom', session_encrypted = decode('01', 'hex'),
              session_iv = decode('01', 'hex'), session_auth_tag = decode('01', 'hex')
        WHERE id = $1`,
      [id],
    );

    const saved = await savePensionConnection(
      1,
      "excellence",
      { username: "new-user", password: "new-pass" },
      { id, label: "  New label  " },
    );
    expect(saved).toEqual({ id });

    const row = await testDb.owner.get<{
      label: string;
      last_error: string | null;
      session_encrypted: Buffer | null;
      session_iv: Buffer | null;
      session_auth_tag: Buffer | null;
    }>(
      `SELECT label, last_error, session_encrypted, session_iv, session_auth_tag
         FROM pension_connections WHERE id = $1`,
      [id],
    );
    expect(row).toEqual({
      label: "New label",
      last_error: null,
      session_encrypted: null,
      session_iv: null,
      session_auth_tag: null,
    });
    const stored = await getPensionCredentials(1, id);
    expect(stored?.fundId).toBe("excellence");
    expect(stored?.credentials).toEqual({ username: "new-user", password: "new-pass" });
  });

  it("inserts instead of updating when the requested id belongs to no row", async () => {
    const id = await addConnection();
    const saved = await savePensionConnection(
      1,
      "meitav",
      { id: "012345678", phone: "0501234567" },
      { id: id + 100_000, label: "Inserted" },
    );
    expect(saved.id).not.toBe(id);
    expect(saved.id).not.toBe(id + 100_000);
    const rows = await testDb.owner.all<{ id: string; fund_id: string; label: string }>(
      `SELECT id::text AS id, fund_id, label FROM pension_connections ORDER BY id`,
    );
    expect(rows).toEqual([
      { id: String(id), fund_id: "excellence", label: "" },
      { id: String(saved.id), fund_id: "meitav", label: "Inserted" },
    ]);
  });

  it("returns null credentials for a missing or other-workspace connection", async () => {
    const id = await addConnection();
    expect(await getPensionCredentials(1, id + 100_000)).toBeNull();
    expect(await getPensionCredentials(2, id)).toBeNull();
  });

  it("lists connections with their live status and labels workspace connections", async () => {
    libraryScrape.mockResolvedValue(success([acct("a", 100)]));
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });
    expect(await listWorkspacePensionConnections(1)).toEqual([
      { id, fundId: "meitav", label: null },
    ]);
    expect(await listPensionConnections(1)).toEqual([
      expect.objectContaining({ id, state: "idle" }),
    ]);

    expect(await startPensionSync(1, id)).toBe(true);
    await waitState(id, "done");
    expect(await listPensionConnections(1)).toEqual([
      expect.objectContaining({ id, fundId: "meitav", label: "", state: "done", message: "1" }),
    ]);
  });

  it("deletes assets of the connection and orphaned fund-level assets with the last sibling", async () => {
    const id = await addConnection("excellence");
    await replacePensionAssets(1, id, [acct("a", 100)]);
    await testDb.owner.query(
      `INSERT INTO assets (workspace_id, name, type, manual_value, note)
       VALUES (1, 'orphan', 'pension', 7, 'pension:excellence:orphan')`,
    );

    await deletePensionConnection(1, id, { deleteAssets: true });

    const connections = await testDb.owner.get<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM pension_connections`,
    );
    const assets = await testDb.owner.get<{ n: number }>(`SELECT COUNT(*)::int AS n FROM assets`);
    expect(connections).toEqual({ n: 0 });
    expect(assets).toEqual({ n: 0 });
  });

  it("keeps the sibling's assets and the shared fund-level assets while a sibling remains", async () => {
    const first = await addConnection("excellence");
    const second = await addConnection("excellence");
    await replacePensionAssets(1, first, [acct("a", 100)]);
    await replacePensionAssets(1, second, [acct("b", 200)]);
    await testDb.owner.query(
      `INSERT INTO assets (workspace_id, name, type, manual_value, note)
       VALUES (1, 'shared', 'pension', 7, 'pension:excellence:legacy')`,
    );

    await deletePensionConnection(1, first, { deleteAssets: true });

    const rows = await testDb.owner.all<{ note: string; value: number }>(
      `SELECT note, manual_value::float8 AS value FROM assets ORDER BY note`,
    );
    expect(rows).toEqual([
      { note: `pension:excellence:${second}:b`, value: 200 },
      { note: "pension:excellence:legacy", value: 7 },
    ]);
  });

  it("leaves assets alone without deleteAssets, and tolerates deleting a missing row", async () => {
    const id = await addConnection();
    await replacePensionAssets(1, id, [acct("a", 100)]);
    await deletePensionConnection(1, id);
    let assets = await testDb.owner.get<{ n: number }>(`SELECT COUNT(*)::int AS n FROM assets`);
    expect(assets).toEqual({ n: 1 });
    await deletePensionConnection(1, id, { deleteAssets: true });
    assets = await testDb.owner.get<{ n: number }>(`SELECT COUNT(*)::int AS n FROM assets`);
    expect(assets).toEqual({ n: 1 });
  });
});

describe("pension run outcomes", () => {
  it("records a successful scrape, replaces assets, updates the log and clears the error", async () => {
    libraryScrape.mockResolvedValue(success([acct("a", 100), acct("b", 250)]));
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });
    await testDb.owner.query(
      `UPDATE pension_connections SET last_error = 'previous' WHERE id = $1`,
      [id],
    );

    expect(await startPensionSync(1, id)).toBe(true);
    await waitState(id, "done");

    expect(await logFor(id)).toMatchObject({ status: "done", message: null, count: 2 });
    expect((await logFor(id))?.completedAt).not.toBeNull();
    const conn = await testDb.owner.get<{ last_error: string | null; at: Date | null }>(
      `SELECT last_error, last_sync_at AS at FROM pension_connections WHERE id = $1`,
      [id],
    );
    expect(conn?.last_error).toBeNull();
    expect(conn?.at).not.toBeNull();
    expect(
      await testDb.owner.all<{ note: string; value: number }>(
        `SELECT note, manual_value::float8 AS value FROM assets ORDER BY note`,
      ),
    ).toEqual([
      { note: `pension:meitav:a`, value: 100 },
      { note: `pension:meitav:b`, value: 250 },
    ]);
    expect(deadline.lastMs).toBe(10 * 60_000);
  });

  it("bubbles a failure message and redacts the credentials it echoes", async () => {
    libraryScrape.mockResolvedValue(
      failure({ errorMessage: "login failed for 012345678 with 0501234567" }),
    );
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });
    await replacePensionAssets(1, id, [acct("a", 100)]);

    const onDone = vi.fn();
    await syncWorkspacePensionsSequential(1, { onDone });

    const stored = await testDb.owner.get<{ last_error: string }>(
      `SELECT last_error FROM pension_connections WHERE id = $1`,
      [id],
    );
    expect(stored?.last_error).not.toContain("0501234567");
    expect(stored?.last_error).not.toContain("012345678");
    expect(await logFor(id)).toMatchObject({
      status: "error",
      message: stored?.last_error,
    });
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({ id }),
      expect.objectContaining({ ok: false, errorMessage: stored?.last_error }),
    );
    const assets = await testDb.owner.get<{ n: number }>(`SELECT COUNT(*)::int AS n FROM assets`);
    expect(assets).toEqual({ n: 1 });
  });

  it("falls back from a missing errorMessage to errorType and then to a generic message", async () => {
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });

    libraryScrape.mockResolvedValueOnce(failure({ errorType: "LOGIN_FAILED" }));
    await syncWorkspacePensionsSequential(1);
    expect((await logFor(id))?.message).toBe("LOGIN_FAILED");

    libraryScrape.mockResolvedValueOnce(failure({}));
    await syncWorkspacePensionsSequential(1);
    expect((await logFor(id))?.message).toBe("Sync failed");
  });

  it("treats a successful scrape without any balance as no data and keeps the assets", async () => {
    libraryScrape.mockResolvedValue(success([acct("a", undefined), acct("b", undefined)]));
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });
    await replacePensionAssets(1, id, [acct("a", 42)]);

    await syncWorkspacePensionsSequential(1);

    expect((await logFor(id))?.message).toBe(SYNC_ERRORS.pensionNoData);
    expect(
      await testDb.owner.all<{ value: number }>(`SELECT manual_value::float8 AS value FROM assets`),
    ).toEqual([{ value: 42 }]);
  });

  it("accepts a scrape when at least one product has a zero balance", async () => {
    libraryScrape.mockResolvedValue(success([acct("a", undefined), acct("b", 0)]));
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });

    await syncWorkspacePensionsSequential(1);

    expect((await logFor(id))?.status).toBe("done");
    expect((await listPensionConnections(1))[0]).toMatchObject({ state: "done", message: "2" });
  });

  it("reports an unexpected scraper rejection with its redacted detail", async () => {
    libraryScrape.mockRejectedValue(new Error("socket failed for 012345678"));
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });

    await syncWorkspacePensionsSequential(1);

    const message = (await logFor(id))?.message ?? "";
    expect(message).toContain(SYNC_ERRORS.pensionUnexpected);
    expect(message).not.toContain("012345678");
    expect(message).toContain("[phone]");
  });

  it("turns the deadline fallback into a timeout failure", async () => {
    deadline.mode = "timeout";
    libraryScrape.mockReturnValue(new Promise(() => undefined));
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });

    await syncWorkspacePensionsSequential(1);

    expect((await logFor(id))?.message).toBe(SYNC_ERRORS.timeout);
    expect(deadline.lastMs).toBe(10 * 60_000);
  });

  it("records an OTP step and continues to success once the code is delivered", async () => {
    let seenLog: { status: string } | undefined;
    libraryScrape.mockImplementation(async (args: { onOtpNeeded: () => Promise<string> }) => {
      const waiting = args.onOtpNeeded();
      await vi.waitFor(async () => {
        seenLog = await testDb.owner.get<{ status: string }>(
          `SELECT status FROM pension_sync_logs ORDER BY id DESC LIMIT 1`,
        );
        expect(seenLog).toEqual({ status: "otp" });
      });
      expect(await waiting).toBe("246810");
      return success([acct("a", 10)]);
    });
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });

    expect(await startPensionSync(1, id)).toBe(true);
    await waitState(id, "otp");
    await vi.waitFor(() => expect(seenLog).toEqual({ status: "otp" }));
    expect(await startPensionSync(1, id)).toBe(false);

    expect(deliverOtp(otpKey(id), 1, "246810")).toEqual({ ok: true });
    await waitState(id, "done");
    cancelOtpRequest(otpKey(id));
  });

  it("publishes progress messages through the status and the log", async () => {
    let seenMessage: string | null = null;
    libraryScrape.mockImplementation(async (args: { onProgress: (m: string) => void }) => {
      args.onProgress("reading balances");
      await vi.waitFor(async () => {
        const row = await testDb.owner.get<{ message: string | null }>(
          `SELECT message FROM pension_sync_logs ORDER BY id DESC LIMIT 1`,
        );
        seenMessage = row?.message ?? null;
        expect(seenMessage).toBe("reading balances");
      });
      return success([acct("a", 10)]);
    });
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });

    await syncWorkspacePensionsSequential(1);

    expect(seenMessage).toBe("reading balances");
    expect((await logFor(id))?.status).toBe("done");
  });

  it("keeps the last good assets when the background run itself throws outside the scrape", async () => {
    const id = await addConnection();
    await replacePensionAssets(1, id, [acct("a", 100)]);
    await testDb.owner.query(
      `UPDATE pension_connections SET credentials_encrypted = decode('00', 'hex') WHERE id = $1`,
      [id],
    );

    expect(await startPensionSync(1, id)).toBe(true);
    await waitState(id, "error");

    expect((await logFor(id))?.status).toBe("error");
    expect(
      await testDb.owner.all<{ value: number }>(`SELECT manual_value::float8 AS value FROM assets`),
    ).toEqual([{ value: 100 }]);
  });

  it("refuses to start a second run while one is running, then finishes the first", async () => {
    let release: ((outcome: ScrapeOutcome) => void) | undefined;
    libraryScrape.mockImplementation(
      () =>
        new Promise<ScrapeOutcome>((resolve) => {
          release = resolve;
        }),
    );
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });

    expect(await startPensionSync(1, id)).toBe(true);
    await waitState(id, "running");
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    expect(await startPensionSync(1, id)).toBe(false);

    release?.(success([acct("a", 10)]));
    await waitState(id, "done");
  });

  it("does not start a run for an unknown connection", async () => {
    expect(await startPensionSync(1, 987_654)).toBe(false);
  });
});

describe("pension session storage", () => {
  it("loads a missing session, saves cookies, then loads the decrypted cookies back", async () => {
    const loaded: unknown[] = [];
    libraryScrape.mockImplementation(
      async (args: {
        session: {
          load: () => Promise<unknown[] | null>;
          save: (id: string, cookies: unknown[]) => Promise<void>;
        };
      }) => {
        const before = await args.session.load();
        loaded.push(before);
        if (before == null) await args.session.save("ignored", [{ name: "sid", value: "v" }]);
        return success([acct("a", 10)]);
      },
    );
    await addConnection("meitav", { id: "012345678", phone: "0501234567" });

    await syncWorkspacePensionsSequential(1);
    await syncWorkspacePensionsSequential(1);

    expect(loaded).toEqual([null, [{ name: "sid", value: "v" }]]);
  });

  it("treats a session row with any missing encrypted part as no session", async () => {
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });
    libraryScrape.mockImplementation(
      async (args: {
        session: {
          load: () => Promise<unknown[] | null>;
          save: (id: string, cookies: unknown[]) => Promise<void>;
        };
      }) => {
        await args.session.save("ignored", [{ name: "sid", value: "v" }]);
        return success([acct("a", 10)]);
      },
    );
    await syncWorkspacePensionsSequential(1);

    const complete = await testDb.owner.get<{
      encrypted: Buffer;
      iv: Buffer;
      tag: Buffer;
    }>(
      `SELECT session_encrypted AS encrypted, session_iv AS iv, session_auth_tag AS tag
         FROM pension_connections WHERE id = $1`,
      [id],
    );
    if (!complete) throw new Error("missing session row");

    const loaded: (unknown[] | null)[] = [];
    libraryScrape.mockImplementation(
      async (args: { session: { load: () => Promise<unknown[] | null> } }) => {
        loaded.push(await args.session.load());
        return success([acct("a", 10)]);
      },
    );

    for (const column of ["session_encrypted", "session_iv", "session_auth_tag"]) {
      await testDb.owner.query(
        `UPDATE pension_connections
            SET session_encrypted = $2, session_iv = $3, session_auth_tag = $4
          WHERE id = $1`,
        [id, complete.encrypted, complete.iv, complete.tag],
      );
      await testDb.owner.query(`UPDATE pension_connections SET ${column} = NULL WHERE id = $1`, [
        id,
      ]);
      await syncWorkspacePensionsSequential(1);
    }

    expect(loaded).toEqual([null, null, null]);
  });
});

describe("scraper selection", () => {
  it("routes Meitav, Migdal, Clal and Menora to the library and the rest to custom scrapers", async () => {
    libraryScrape.mockResolvedValue(success([acct("a", 10)]));
    customScrape.mockResolvedValue(success([acct("a", 10)]));

    const funds = [
      "meitav",
      "harel",
      "migdal",
      "clal",
      "menora",
      "altshuler",
      "phoenix",
      "excellence",
    ] as const;
    for (const fund of funds) await addConnection(fund);

    await syncWorkspacePensionsSequential(1);

    expect(libraryScrape.mock.calls.map(([args]) => args.fundId).sort()).toEqual(
      ["clal", "meitav", "menora", "migdal"].sort(),
    );
    expect(customScrape.mock.calls.map(([fund]) => fund).sort()).toEqual(
      ["altshuler", "excellence", "harel", "phoenix"].sort(),
    );
    expect(libraryScrape.mock.calls[0][0].screenshotPath).toBeUndefined();
  });

  it("runs different funds in parallel and the same fund strictly in order", async () => {
    const started: string[] = [];
    const release = new Map<string, Array<(value: ScrapeOutcome) => void>>();
    libraryScrape.mockImplementation(
      (args: { fundId: string }) =>
        new Promise<ScrapeOutcome>((resolve) => {
          started.push(args.fundId);
          const list = release.get(args.fundId) ?? [];
          list.push(resolve);
          release.set(args.fundId, list);
        }),
    );
    const meitav = await addConnection("meitav", { id: "1", phone: "0500000001" });
    const meitav2 = await addConnection("meitav", { id: "2", phone: "0500000002" });
    const clal = await addConnection("clal", { id: "3", phone: "0500000003" });

    const done: number[] = [];
    const running = syncWorkspacePensionsSequential(1, {
      onDone: (conn) => done.push(conn.id),
    });

    // Both fund groups start before either resolves; the second Meitav waits for the first.
    await vi.waitFor(() => expect([...started].sort()).toEqual(["clal", "meitav"]));
    release.get("meitav")?.[0](success([acct("a", 1)]));
    await vi.waitFor(() => expect(started.filter((f) => f === "meitav")).toHaveLength(2));
    release.get("clal")?.[0](success([acct("b", 2)]));
    release.get("meitav")?.[1](success([acct("c", 3)]));
    await running;

    expect(done.sort()).toEqual([meitav, meitav2, clal].sort());
  });

  it("waits for a connection that is already running and does not start it twice", async () => {
    let release: ((value: ScrapeOutcome) => void) | undefined;
    libraryScrape.mockImplementation(
      () =>
        new Promise<ScrapeOutcome>((resolve) => {
          release = resolve;
        }),
    );
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });
    expect(await startPensionSync(1, id)).toBe(true);
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));

    const onStart = vi.fn();
    const onDone = vi.fn();
    const running = syncWorkspacePensionsSequential(1, { onStart, onDone });
    await new Promise((resolve) => setTimeout(resolve, 50));
    release?.(success([acct("a", 10)]));
    await running;

    expect(onStart).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect((await logFor(id))?.status).toBe("done");
  });

  it("waits while a connection is waiting for OTP", async () => {
    libraryScrape.mockImplementation(async (args: { onOtpNeeded: () => Promise<string> }) => {
      await args.onOtpNeeded();
      return success([acct("a", 10)]);
    });
    const id = await addConnection("meitav", { id: "012345678", phone: "0501234567" });
    expect(await startPensionSync(1, id)).toBe(true);
    await waitState(id, "otp");

    const onStart = vi.fn();
    const running = syncWorkspacePensionsSequential(1, { onStart });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const releaseOtp = () => deliverOtp(otpKey(id), 1, "135790");
    releaseOtp();
    await running;
    cancelOtpRequest(otpKey(id));

    expect(onStart).not.toHaveBeenCalled();
    expect((await logFor(id))?.status).toBe("done");
  });

  it("reports the error callback when an existing connection cannot be decrypted", async () => {
    const id = await addConnection("excellence");
    await testDb.owner.query(
      `UPDATE pension_connections SET credentials_encrypted = decode('00', 'hex') WHERE id = $1`,
      [id],
    );

    const onDone = vi.fn();
    await syncWorkspacePensionsSequential(1, { onDone });

    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({ id }),
      expect.objectContaining({ ok: false, errorMessage: expect.stringContaining("Error") }),
    );
    expect((await logFor(id))?.status).toBe("error");
  });
});

describe("replacePensionAssets branches", () => {
  it("works without a stored connection, and fills defaults for sparse scraped accounts", async () => {
    const connectionId = 987_654;
    await replacePensionAssets(1, connectionId, [
      {
        accountNumber: "cash",
        balance: 12,
        currency: "",
        transactions: [],
        liquid: true,
      } as ScrapedAccount,
      {
        accountNumber: "tracked",
        label: "Tracked",
        balance: 20,
        currency: "USD",
        transactions: [],
        assetType: "stock",
        quantity: 2,
        costBasis: 10,
        feeDeposit: 1,
        feeBalance: 2,
        monthlyDeposit: 3,
        details: { source: "test" },
      } as ScrapedAccount,
    ]);

    const rows = await testDb.owner.all<{
      note: string;
      name: string;
      type: string;
      currency: string;
      quantity: number | null;
      cost: number | null;
      liquid: boolean;
      details: unknown;
    }>(
      `SELECT note, name, type, currency, quantity::float8 AS quantity,
              cost_basis::float8 AS cost, liquid, details
         FROM assets ORDER BY note`,
    );
    expect(rows).toEqual([
      {
        note: `pension:${connectionId}:cash`,
        name: "cash",
        type: "pension",
        currency: "ILS",
        quantity: null,
        cost: null,
        liquid: true,
        details: null,
      },
      {
        note: `pension:${connectionId}:tracked`,
        name: "Tracked",
        type: "stock",
        currency: "USD",
        quantity: 2,
        cost: 10,
        liquid: false,
        details: { source: "test" },
      },
    ]);
  });

  it("re-keys fund-level and legacy connection-level assets onto a sibling-scoped key", async () => {
    const first = await addConnection("excellence");
    const second = await addConnection("excellence");
    await testDb.owner.query(
      `INSERT INTO assets (workspace_id, name, type, manual_value, note) VALUES
       (1, 'fund', 'pension', 100, 'pension:excellence:a'),
       (1, 'legacy', 'pension', 50, 'pension:${first}:b')`,
    );

    await replacePensionAssets(1, first, [acct("a", 110), acct("b", 60)]);

    expect(
      await testDb.owner.all<{ note: string; value: number }>(
        `SELECT note, manual_value::float8 AS value FROM assets ORDER BY note`,
      ),
    ).toEqual([
      { note: `pension:excellence:${first}:a`, value: 110 },
      { note: `pension:excellence:${first}:b`, value: 60 },
    ]);
    const connections = await testDb.owner.get<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM pension_connections`,
    );
    expect(connections).toEqual({ n: 2 });
    expect(second).not.toBe(first);
  });

  it("removes dropped products without history and zeroes the ones with history", async () => {
    const id = await addConnection("excellence");
    await replacePensionAssets(1, id, [acct("keep", 10), acct("gone", 20), acct("zeroed", 30)]);
    const zeroed = await testDb.owner.get<{ id: string }>(
      `SELECT id::text AS id FROM assets WHERE note = $1`,
      [`pension:excellence:zeroed`],
    );
    if (!zeroed) throw new Error("missing zeroed asset");
    await testDb.owner.query(
      `INSERT INTO asset_snapshots (asset_id, date, value_ils) VALUES ($1, '2026-01-01', 30)`,
      [zeroed.id],
    );

    await replacePensionAssets(1, id, [acct("keep", 11)]);

    expect(
      await testDb.owner.all<{ note: string; value: number }>(
        `SELECT note, manual_value::float8 AS value FROM assets ORDER BY note`,
      ),
    ).toEqual([
      { note: "pension:excellence:keep", value: 11 },
      { note: "pension:excellence:zeroed", value: 0 },
    ]);
  });

  it("keeps a listed product without a balance unchanged", async () => {
    const id = await addConnection("excellence");
    await replacePensionAssets(1, id, [acct("a", 100)]);
    await replacePensionAssets(1, id, [acct("a", undefined)]);
    expect(
      await testDb.owner.all<{ value: number }>(`SELECT manual_value::float8 AS value FROM assets`),
    ).toEqual([{ value: 100 }]);
  });
});

describe("sync logs", () => {
  const insertBankRun = (startedAt: string, provider = "hapoalim", error: string | null = null) =>
    testDb.owner.query(
      `INSERT INTO sync_runs
         (workspace_id, provider, started_at, completed_at, status, error_message, transactions_added, scrape_from_date)
       VALUES (1, $1, $2::timestamptz, $2::timestamptz, 'completed', $3, 4, '2025-01-01')`,
      [provider, `${startedAt}+00`, error],
    );

  const insertPensionLog = (connectionId: number, startedAt: string, status = "done") =>
    testDb.owner.query(
      `INSERT INTO pension_sync_logs
         (workspace_id, connection_id, fund_id, status, message, accounts_count, started_at, completed_at)
       VALUES (1, $1, 'meitav', $2, 'ok', 2, $3::timestamptz, $3::timestamptz)`,
      [connectionId, status, `${startedAt}+00`],
    );

  it("combines bank and investment rows newest first and honours the limit", async () => {
    await insertBankRun("2026-01-01 10:00:00");
    await insertPensionLog(17, "2026-01-02 10:00:00");
    await insertBankRun("2026-01-03 10:00:00", "leumi", "old failure");

    const all = await listAllSyncLogs(1);
    expect(all).toHaveLength(3);
    expect(all.map((e) => [e.kind, e.startedAt])).toEqual([
      ["bank", "2026-01-03 10:00:00"],
      ["investment", "2026-01-02 10:00:00"],
      ["bank", "2026-01-01 10:00:00"],
    ]);
    expect(all[0]).toMatchObject({ provider: "leumi", message: "old failure", count: 4 });
    expect(all[0].id).toMatch(/^bank-0-/);
    expect(all[1]).toEqual({
      id: expect.stringMatching(/^inv-\d+$/),
      kind: "investment",
      provider: "meitav",
      status: "done",
      message: "ok",
      count: 2,
      startedAt: "2026-01-02 10:00:00",
      completedAt: "2026-01-02 10:00:00",
    });
    expect(await listAllSyncLogs(1, 2)).toHaveLength(2);
  });

  it("hides runs that started before the workspace's clear marker", async () => {
    await insertBankRun("2026-01-01 10:00:00");
    await insertPensionLog(17, "2026-01-02 10:00:00");
    await testDb.owner.query(
      `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
       VALUES (1, 'logs_cleared_at', '2026-01-02 10:00:00+00', now())`,
    );

    await insertBankRun("2026-01-04 10:00:00", "max");
    expect((await listAllSyncLogs(1)).map((e) => e.kind)).toEqual(["bank"]);
  });

  it("clears pension logs and unreferenced bank runs but keeps a run a transaction points at", async () => {
    await insertPensionLog(17, "2026-01-01 10:00:00");
    await insertBankRun("2026-01-01 10:00:00");
    await insertBankRun("2026-01-02 10:00:00", "leumi");
    const kept = await testDb.owner.get<{ id: string }>(
      `SELECT id::text AS id FROM sync_runs WHERE provider = 'leumi'`,
    );
    if (!kept) throw new Error("missing kept run");
    await testDb.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount,
          original_currency, charged_amount, description, type, status, provider,
          sync_run_id, dedup_hash)
       VALUES (1, '1', '2026-01-01', '2026-01-01', -10, 'ILS', -10, 'shop',
               'normal', 'completed', 'leumi', $1, 'hash-1')`,
      [kept.id],
    );

    expect(await clearAllSyncLogs(1)).toBe(2);
    expect(await testDb.owner.all<{ provider: string }>(`SELECT provider FROM sync_runs`)).toEqual([
      { provider: "leumi" },
    ]);
    expect(await listAllSyncLogs(1)).toEqual([]);
    const marker = await testDb.owner.get<{ value: string }>(
      `SELECT value FROM workspace_settings WHERE workspace_id = 1 AND key = 'logs_cleared_at'`,
    );
    expect(marker).toMatchObject({
      value: expect.stringMatching(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/),
    });
  });
});
