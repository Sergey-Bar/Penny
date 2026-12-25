import "server-only";

import { israelDay, israelToday } from "@/server/lib/date-utils";
import { finiteOrZero } from "@/lib/finite";

export interface MetricLabels {
  [key: string]: string | number | boolean;
}

export interface MetricRow {
  day: string;
  name: string;
  labels: Record<string, string>;
  count: number;
  sum: number;
}

/**
 * In-process metrics rollups. No database connection is opened here: the v2.2 SQLite connection
 * must never see HTTP traffic (the Home cache invalidates on its total_changes), and the v3
 * PostgreSQL runtime records its own counters without stealing a pool connection per request.
 * The map is bounded and best-effort; a busy process drops samples rather than failing a request.
 */
const MAX_SERIES = 5_000;

interface Series {
  day: string;
  name: string;
  labelsJson: string;
  labels: Record<string, string>;
  count: number;
  sum: number;
}

declare global {
  var __pennyMetrics: Map<string, Series> | undefined;
}

function store(): Map<string, Series> {
  globalThis.__pennyMetrics ??= new Map();
  return globalThis.__pennyMetrics;
}

/** Kept for callers that close the legacy connection; there is no metrics DB to close now. */
export function closeMetricsDb(): void {
  // Intentional no-op.
}

function normalizeValue(value: string | number | boolean): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value).slice(0, 80);
}

function normalizeLabels(labels: MetricLabels = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of Object.keys(labels).sort((a, b) => a.localeCompare(b))) {
    const value = labels[key];
    if (value === undefined) continue;
    out[key.slice(0, 40)] = normalizeValue(value);
  }
  return out;
}

export function recordMetric(name: string, labels: MetricLabels = {}, count = 1, sum = 0): void {
  try {
    const day = israelToday();
    const normalized = normalizeLabels(labels);
    const labelsJson = JSON.stringify(normalized);
    const key = `${day}\u0000${name}\u0000${labelsJson}`;
    const metrics = store();
    const existing = metrics.get(key);
    const safeCount = Math.max(0, Math.trunc(count));
    const safeSum = finiteOrZero(sum);
    if (existing) {
      existing.count += safeCount;
      existing.sum += safeSum;
      return;
    }
    if (metrics.size >= MAX_SERIES) return;
    metrics.set(key, {
      day,
      name,
      labelsJson,
      labels: normalized,
      count: safeCount,
      sum: safeSum,
    });
  } catch {
    // Metrics are best-effort and must never fail the operation they describe.
  }
}

export function recordJobMetric(type: string, status: string, durationMs?: number): void {
  recordMetric("jobs_total", { type, status });
  if (durationMs != null) recordMetric("job_duration_ms", { type }, 1, durationMs);
}

export function recordHttpMetric(
  method: string,
  route: string,
  status: number,
  durationMs: number,
): void {
  recordMetric("http_requests_total", { method, route, status });
  recordMetric("http_request_duration_ms", { method, route }, 1, durationMs);
}

export function recordSyncMetric(status: string, durationMs?: number): void {
  recordMetric("sync_runs_total", { status });
  if (durationMs != null) recordMetric("sync_duration_ms", {}, 1, durationMs);
}

export function recordIntegrityViolations(kind: string, count: number): void {
  if (count <= 0) return;
  recordMetric("integrity_violations_total", { kind }, count);
}

export function recordDbBusy(): void {
  recordMetric("db_busy_total");
}

/** Snapshot of the rollups, newest day first, for the ops metrics endpoint and tests. */
export function snapshotMetrics(days = 7, now = new Date()): MetricRow[] {
  const cutoff = israelDay(new Date(now.getTime() - Math.max(1, days) * 86_400_000).toISOString());
  return [...store().values()]
    .filter((row) => row.day >= cutoff)
    .sort((a, b) => b.day.localeCompare(a.day) || a.name.localeCompare(b.name))
    .map((row) => ({
      day: row.day,
      name: row.name,
      labels: row.labels,
      count: row.count,
      sum: row.sum,
    }));
}

/** Test helper: clears all in-process metrics. */
export function resetMetrics(): void {
  store().clear();
}
