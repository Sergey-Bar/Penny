import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

// HTTP metrics are in-process rollups now: recording a metric must not touch the SQLite app
// connection (the Home cache invalidates on its total_changes) and must not need a database at all.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-metrics-conn-"));

const { closeDb, getDb } = await import("@/server/db");
const { probeDatabase } = await import("@/server/db/encryption");
const { recordHttpMetric, recordMetric, resetMetrics, snapshotMetrics } =
  await import("@/server/observability/metrics");
const { dataDir, dbPath } = await import("@/server/lib/data-dir");

beforeEach(() => {
  resetMetrics();
});

describe("metrics connection", () => {
  it("records a metric without changing the app connection's total_changes", () => {
    const app = getDb();
    const before = (app.prepare("SELECT total_changes() AS n").get() as { n: number }).n;

    recordMetric("test_metric", { route: "unit" });
    recordHttpMetric("GET", "v3/today", 200, 12);

    const after = (app.prepare("SELECT total_changes() AS n").get() as { n: number }).n;
    expect(after).toBe(before);

    const snapshot = snapshotMetrics(7);
    expect(snapshot).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "test_metric",
          labels: { route: "unit" },
          count: 1,
        }),
        expect.objectContaining({
          name: "http_requests_total",
          labels: { method: "GET", route: "v3/today", status: "200" },
          count: 1,
        }),
      ]),
    );
  });

  it("closeDb releases the app database and metrics remain in-process only", () => {
    recordMetric("survives_close");
    closeDb();
    expect(snapshotMetrics(7).some((row) => row.name === "survives_close")).toBe(true);
    const observer = probeDatabase(dbPath(dataDir()));
    try {
      expect(observer.prepare("SELECT 1").get()).toEqual({ "1": 1 });
    } finally {
      observer.close();
    }
  });
});
