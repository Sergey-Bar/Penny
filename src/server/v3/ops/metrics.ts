/**
 * Small protected-origin-free metrics registry for the v3 backend. Labels are an allowlist of
 * route, status, class, queue, method and outcome: no amount, description, account name or token
 * can be recorded even by mistake because unknown label keys are dropped.
 */
export interface V3MetricLabels {
  route?: string;
  method?: string;
  status?: number | string;
  class?: string;
  queue?: string;
  outcome?: string;
  table?: string;
  kind?: string;
}

export type MetricKind = "counter" | "gauge" | "histogram";

interface MetricSample {
  name: string;
  kind: MetricKind;
  labels: Record<string, string>;
  value: number;
  count: number;
  sum: number;
}

const ALLOWED_LABELS = new Set([
  "route",
  "method",
  "status",
  "class",
  "queue",
  "outcome",
  "table",
  "kind",
]);
const MAX_SERIES = 2_000;

declare global {
  var __pennyV3Metrics: Map<string, MetricSample> | undefined;
}

function registry(): Map<string, MetricSample> {
  globalThis.__pennyV3Metrics ??= new Map();
  return globalThis.__pennyV3Metrics;
}

function cleanLabels(labels: V3MetricLabels = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of Object.keys(labels).sort()) {
    if (!ALLOWED_LABELS.has(key)) continue;
    const value = labels[key as keyof V3MetricLabels];
    if (value === undefined) continue;
    out[key] = String(value).slice(0, 80);
  }
  return out;
}

function keyOf(name: string, labels: Record<string, string>): string {
  return `${name}\u0000${JSON.stringify(labels)}`;
}

function bump(
  name: string,
  kind: MetricKind,
  labels: V3MetricLabels,
  value: number,
  count = 1,
): void {
  const clean = cleanLabels(labels);
  const key = keyOf(name, clean);
  const map = registry();
  const existing = map.get(key);
  if (existing) {
    existing.value += value;
    existing.count += count;
    existing.sum += value;
    return;
  }
  if (map.size >= MAX_SERIES) return;
  map.set(key, { name, kind, labels: clean, value, count, sum: value });
}

export function incrementCounter(name: string, labels: V3MetricLabels = {}, amount = 1): void {
  bump(name, "counter", labels, amount);
}

export function setGauge(name: string, value: number, labels: V3MetricLabels = {}): void {
  const clean = cleanLabels(labels);
  const key = keyOf(name, clean);
  const map = registry();
  map.set(key, {
    name,
    kind: "gauge",
    labels: clean,
    value,
    count: 1,
    sum: value,
  });
}

function observeHistogram(name: string, valueMs: number, labels: V3MetricLabels = {}): void {
  const clean = cleanLabels(labels);
  const key = keyOf(`${name}\u0000histogram`, clean);
  const map = registry();
  const existing = map.get(key);
  if (existing) {
    existing.count += 1;
    existing.sum += valueMs;
    existing.value = existing.sum / existing.count;
    return;
  }
  if (map.size >= MAX_SERIES) return;
  map.set(key, {
    name,
    kind: "histogram",
    labels: clean,
    value: valueMs,
    count: 1,
    sum: valueMs,
  });
}

export function recordRouteMetric(input: {
  method: string;
  route: string;
  status: number;
  durationMs: number;
}): void {
  const labels: V3MetricLabels = {
    method: input.method.toUpperCase(),
    route: input.route,
    status: input.status,
    class: `${Math.floor(input.status / 100)}xx`,
  };
  incrementCounter("v3_http_requests_total", labels);
  observeHistogram("v3_http_request_duration_ms", input.durationMs, {
    method: input.method.toUpperCase(),
    route: input.route,
  });
}

function escapeLabel(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

export function renderPrometheusMetrics(): string {
  const lines: string[] = [];
  for (const sample of [...registry().values()].sort((a, b) =>
    `${a.name}${JSON.stringify(a.labels)}`.localeCompare(`${b.name}${JSON.stringify(b.labels)}`),
  )) {
    const labels = Object.entries(sample.labels)
      .map(([key, value]) => `${key}="${escapeLabel(value)}"`)
      .join(",");
    const suffix = labels ? `{${labels}}` : "";
    if (sample.kind === "histogram") {
      lines.push(`# TYPE ${sample.name} summary`);
      lines.push(`${sample.name}_count${suffix} ${sample.count}`);
      lines.push(`${sample.name}_sum${suffix} ${sample.sum}`);
    } else {
      lines.push(`# TYPE ${sample.name} ${sample.kind}`);
      lines.push(`${sample.name}${suffix} ${sample.value}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

export function metricsSnapshot(): Array<{
  name: string;
  kind: MetricKind;
  labels: Record<string, string>;
  value: number;
  count: number;
  sum: number;
}> {
  return [...registry().values()];
}

export function resetV3Metrics(): void {
  registry().clear();
}
