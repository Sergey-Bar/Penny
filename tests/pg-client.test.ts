import { describe, expect, it, vi } from "vitest";
import type pg from "pg";
import { createPgClient } from "@penny/db";

describe("createPgClient", () => {
  it("survives an idle connection error instead of crashing the process", async () => {
    const client = createPgClient({ connectionString: "postgres://nobody@127.0.0.1:1/none" });
    // The pool is private; reaching in is the only way to fire an idle-client error.
    const pool = (client as unknown as { pool: pg.Pool }).pool;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // An EventEmitter with no 'error' listener throws here, which in production ends the process.
    expect(() =>
      pool.emit("error", new Error("terminating connection"), {} as pg.PoolClient),
    ).not.toThrow();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
    await pool.end();
  });
});
